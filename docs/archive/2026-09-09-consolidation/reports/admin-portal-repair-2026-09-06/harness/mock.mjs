// RECON MOCK — intercepts the portal's API surface at the browser boundary.
// Nothing here reaches a network. The session it serves is a synthetic operator.
import * as F from "./fixtures.mjs";

export const TOKEN = "recon-token";

const ACTION_TIERS = {
  review_queue: "mod", clear_content: "mod", soft_hide_content: "mod", quarantine_content: "mod", remove_content: "mod",
  restore_content_own: "mod", restore_content_any: "admin", override_decision: "admin",
  handle_reports: "mod", escalate_report: "mod", resolve_report: "mod",
  temp_restrict_user_short: "mod", temp_restrict_user_long: "mod", ban_user: "mod", suspend_user: "mod",
  lift_own_ban: "mod", lift_any_ban: "admin", erase_user: "root", view_user_history: "mod",
  view_user_case_notes: "mod", add_user_case_note: "mod", pin_user_case_note: "mod", delete_user_case_note: "admin",
  assign_queue_items: "admin", batch_action: "mod",
  review_appeals: "mod", action_appeal_own: "mod", action_appeal: "admin",
  review_bug_reports: "admin", escalate_bug_to_root: "admin", comment_on_bug: "admin", mark_bug_resolved: "admin",
  review_feedback: "admin", respond_to_feedback: "admin", close_feedback: "admin",
  generate_transparency_report: "admin", view_mod_performance: "admin",
  reverse_mod_decision: "admin", reverse_admin_decision: "root",
  promote_mod: "admin", revoke_mod: "admin", promote_admin: "root", revoke_admin: "root",
  manage_mods: "admin", manage_admins: "root", reset_privileged_credentials: "admin",
  view_own_audit: "mod", view_mod_audit: "admin", view_full_audit: "root", view_admin_root_audit: "root",
  adjust_policy_thresholds: "admin", create_policy_version: "root", activate_policy: "root",
  platform_kill_switch: "root", configure_portal_path: "root", configure_signup_mode: "root",
  configure_waitlist_url: "root", configure_backer_claim_mode: "root", configure_email_sender_mode: "root",
  send_test_email: "root", set_ip_allowlist: "admin", mass_session_revoke: "root",
  force_account_suspend: "admin", revoke_sessions: "admin", export_audit: "root", backfill_moderation: "root",
  execute_username_confirmation_blast: "root", execute_username_reopen_blast: "root", generate_backer_code_batch: "root",
  execute_username_import: "admin", execute_username_processing: "admin", view_username_reservations: "admin",
  reissue_username_claim_code: "admin", execute_username_release_sweep: "admin", view_backer_fulfillment: "admin",
  revoke_backer_code: "admin", cleanup_backer_code_reservations: "admin", grant_backer_badge_manual: "admin",
  view_platform_health: "admin", view_platform_audience: "admin",
  run_ops_reap_embed_jobs: "admin", run_ops_cleanup_auth_onboarding: "admin",
  view_control_plane: "admin",
  view_intelligence_economics: "admin", manage_intelligence_providers: "root", manage_intelligence_routing: "root",
  manage_intelligence_model_policy: "root", manage_intelligence_pricing: "root", revalue_intelligence_calls: "root",
  halt_intelligence_routing: "mod",
  view_verse_envelope: "mod", view_platform_jobs: "admin", run_ops_retry_embed_jobs: "admin",
  run_ops_scheduler_pause: "admin", reconcile_ops_run: "admin", request_verse_support: "admin",
  view_verse_support: "admin", support_verse_under_grant: "mod", review_observer_recommendations: "admin",
  view_support_services: "admin", patch_support_service_policy: "admin",
  view_platform_incidents: "mod", manage_platform_incident: "mod", close_platform_incident: "admin",
  view_automation_policies: "admin", author_automation_policy: "admin", arm_automation: "root", halt_automation: "mod",
  restrict_verse_platform: "admin", release_verse_platform: "admin", quarantine_verse_platform: "root",
  view_moderation_stats: "mod", view_user_mod_record: "admin", view_platform_config: "root",
};

const RANK = { mod: 1, admin: 2, root: 3 };

export function actionsFor(tier) {
  return Object.entries(ACTION_TIERS).filter(([, need]) => RANK[tier] >= RANK[need]).map(([a]) => a);
}

export async function installMock(page, {
  tier = "root",
  username = "root_operator",
  // R6 — what the live stream delivers, so a check can drive it.
  streamFrames = [],
  crossInstance = true,
  // The audience record before the migration is applied — a state the panel
  // must name rather than render as an empty platform.
  audienceTableMissing = false,
} = {}) {
  const streamOptions = { frames: streamFrames, crossInstance };
  const audienceOptions = { tableMissing: audienceTableMissing };
  const unhandled = [];

  await page.route(`**/p/${TOKEN}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(`/p/${TOKEN}`, "");
    const method = req.method();

    if (req.resourceType() === "document" || path.startsWith("/assets/") || path.startsWith("/src/") || path.startsWith("/@")) {
      return route.continue();
    }

    const json = (body, status = 200) => route.fulfill({ status, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const is = (re) => re.test(path);

    if (path === "/csrf") return json({ ok: true, token: "csrf" });

    // R6 — the privileged live stream. A real SSE body over the mock, so the
    // client's reader, framing, revision handling and reconnect are exercised
    // rather than stubbed. `streamScript` lets a check drive what arrives.
    if (path === "/stream") {
      const requested = (req.headers()["x-priv-stream-topics"] || "").split(",").filter(Boolean);
      const permitted = requested.filter((topic) => {
        if (topic === "automation" || topic === "open_runs" || topic.startsWith("run:")) return RANK[tier] >= RANK.admin;
        return true;
      });
      const frames = [
        `event: hello\ndata: ${JSON.stringify({
          protocolVersion: 1,
          granted: permitted,
          refused: requested.filter((topic) => !permitted.includes(topic)).map((topic) => ({ topic, reason: "unauthorized" })),
          permittedTopics: RANK[tier] >= RANK.admin ? ["emergency", "automation", "open_runs", "run"] : ["emergency"],
          heartbeatMs: 15000,
          delivery: { crossInstance: streamOptions.crossInstance !== false, externalChangeLatencyFloorMs: 3000, fallbackPollMs: 15000 },
          snapshotRequired: true,
          serverTime: new Date().toISOString(),
        })}\n\n`,
        ...streamOptions.frames.map((frame) =>
          `event: ${frame.event}\ndata: ${JSON.stringify(frame.data)}\n\n`),
      ];
      return route.fulfill({
        status: 200,
        headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store" },
        body: frames.join(""),
      });
    }

    if (path === "/stream/health") {
      return json({
        protocolVersion: 1,
        hub: { connections: 1, actors: 1, topics: {}, counters: {} },
        bus: { configured: true, ready: true, crossInstance: true, lastError: null, counters: {} },
        watcher: { running: true, intervalMs: 3000, lastPollAt: new Date().toISOString(), lastPollOk: true },
        mechanism: "Direct emits fanned out over Redis, plus a shared snapshot watcher.",
      });
    }
    if (path === "/auth/me") return json({ account: { id: `${tier}-account-id`, username, tier, status: "active", last_login_at: new Date(Date.now() - 240000).toISOString() }, availableActions: actionsFor(tier) });
    if (path === "/auth/login") return json({ account: { id: `${tier}-account-id`, username, tier } });
    if (path === "/auth/logout") return json({ ok: true });
    if (path === "/auth/step-up") return json({ stepUpToken: "st", expiresIn: 300 });
    if (path === "/auth/execution-intent/issue") return json({ intentToken: "it" });

    if (path === "/stats") return json(F.stats);

    // R3 — the list endpoints now describe their own answer. The mock applies
    // the same predicates the server does, so the browser verification actually
    // exercises the server-side filtering path rather than a fixture that
    // ignores the query and makes any client-side filter look correct.
    const pageOf = (rows, { defaultLimit = 50 } = {}) => {
      const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit"), 10) || defaultLimit, 1), 200);
      const offset = Math.max(parseInt(url.searchParams.get("offset"), 10) || 0, 0);
      const slice = rows.slice(offset, offset + limit);
      return {
        slice,
        page: {
          returned: slice.length,
          total: rows.length,
          totalIsKnown: true,
          offset,
          limit,
          hasMore: offset + slice.length < rows.length,
        },
      };
    };

    const queueFacets = {
      subjectTypes: F.SUBJECT_TYPE_VOCABULARY,
      origins: ["main", "verse"],
      reasonCodes: F.REASON_CODE_VOCABULARY,
      sorts: ["time-desc", "time-asc"],
    };

    const filterQueue = (rows) => {
      const subjectType = url.searchParams.get("subjectType");
      const origin = url.searchParams.get("origin");
      const reasonCode = url.searchParams.get("reasonCode");
      const assignedTo = url.searchParams.get("assignedTo");
      const sort = url.searchParams.get("sort") || "time-desc";
      let out = rows.filter((row) => (
        (!subjectType || row.subject_type === subjectType)
        && (!origin || row.origin_architecture === origin)
        && (!reasonCode || (row.reason_codes || []).includes(reasonCode))
        && (!assignedTo || row.assigned_to === assignedTo)
      ));
      out = [...out].sort((a, b) => {
        const at = new Date(a.updated_at || a.created_at || 0).getTime();
        const bt = new Date(b.updated_at || b.created_at || 0).getTime();
        return sort === "time-asc" ? at - bt : bt - at;
      });
      return out;
    };

    if (path === "/queue/pending" || path === "/queue/flagged") {
      const source = path === "/queue/flagged" ? F.queueFlagged : F.queuePending;
      const matched = filterQueue(source);
      const { slice, page } = pageOf(matched);
      return json({
        items: slice,
        count: slice.length,
        page,
        sortScope: "dataset",
        facets: queueFacets,
        appliedFilters: {
          subjectType: url.searchParams.get("subjectType"),
          origin: url.searchParams.get("origin"),
          reasonCode: url.searchParams.get("reasonCode"),
          assignedTo: url.searchParams.get("assignedTo"),
          sort: url.searchParams.get("sort") || "time-desc",
        },
      });
    }
    if (is(/^\/queue\/item\//)) return json(F.contentDetail);
    if (path === "/queue/assign") return json({ ok: true });
    if (is(/^\/actions\//)) return json({ updated: F.queuePending[0], processed: 3, failed: 0 });

    if (path === "/reports") {
      const status = url.searchParams.get("status");
      const subjectType = url.searchParams.get("subjectType");
      const reasonCode = url.searchParams.get("reasonCode");
      const matched = F.reports.filter((row) => (
        (!status || row.status === status)
        && (!subjectType || row.subject_type === subjectType)
        && (!reasonCode || row.reason_code === reasonCode)
      ));
      const { slice, page } = pageOf(matched);
      return json({
        reports: slice,
        count: slice.length,
        page,
        facets: {
          statuses: ["open", "under_review", "resolved_action", "resolved_no_action", "escalated"],
          subjectTypes: F.SUBJECT_TYPE_VOCABULARY,
          reasonCodes: F.REASON_CODE_VOCABULARY,
        },
        appliedFilters: { status, subjectType, reasonCode },
      });
    }
    if (path === "/reports/transparency") return json(F.transparencyReport);
    if (is(/^\/reports\/\d+/)) return json({ report: F.reports[0] });

    if (path === "/appeals") return json({ appeals: F.appeals });
    if (is(/^\/appeals\/[^/]+$/)) return json({ appeal: F.appeals[0], contentDetail: F.contentDetail.rawContent, modState: F.contentDetail.modState, events: F.contentDetail.auditTrail });
    if (is(/^\/appeals\//)) return json({ ok: true });

    if (path === "/audit") {
      const actionType = url.searchParams.get("actionType");
      const targetType = url.searchParams.get("targetType");
      const actorTier = url.searchParams.get("actorTier");
      const targetId = url.searchParams.get("targetId");
      const correlationId = url.searchParams.get("correlationId");
      const matched = F.auditEvents.filter((row) => (
        (!actionType || row.action_type === actionType)
        && (!targetType || row.target_type === targetType)
        && (!actorTier || row.actor_tier === actorTier)
        && (!targetId || String(row.target_id) === targetId)
        && (!correlationId || row.correlation_id === correlationId)
      ));
      const { slice, page } = pageOf(matched, { defaultLimit: 100 });
      const scope = tier === "root" ? "all" : tier === "admin" ? "moderation" : "own";
      return json({
        events: slice,
        page,
        scope,
        facets: {
          // Every action the platform can emit — deliberately a SUPERSET of
          // what any one page contains, which is the point of F-16.
          actionTypes: scope === "moderation" ? F.MODERATION_AUDIT_ACTIONS : F.AUDIT_ACTION_VOCABULARY,
          targetTypes: F.AUDIT_TARGET_VOCABULARY,
          actorTiers: ["mod", "admin", "root"],
        },
      });
    }

    if (path === "/accounts") return json({ accounts: F.accountsByTier[url.searchParams.get("tier") || "mod"] || [] });
    if (path === "/accounts/performance") return json({ mods: F.performanceMods });
    if (path === "/accounts/create") return json({ account: { id: "new", username: "new_operator", tier: "mod" }, totpSecret: "FIXTURESECRET123" }, 201);
    if (is(/^\/accounts\/[^/]+\/sessions$/)) return json({ sessions: Array.from({ length: 3 }, (_, i) => ({ id: `sess-${i}-9c2f-3e81a0d47b62`, tier_at_creation: "mod", ip_address: `198.51.100.${i}`, last_activity_at: new Date(Date.now() - i * 60000).toISOString(), expires_at: new Date(Date.now() + 3600000).toISOString() })) });
    if (is(/^\/accounts\//)) return json({ ok: true });
    if (is(/^\/sessions\//)) return json({ ok: true });

    // R5 — typed user search. The mock parses intent the same way the server
    // does, so a screen that ignores `matchedOn` or re-reads a numeric query as
    // an id produces a different answer here and the check catches it.
    if (path === "/users/search") {
      const raw = (url.searchParams.get("q") || "").trim();
      if (raw.length < 2) return json({ users: [], query: { raw, intent: "empty" }, matchMode: null });

      const idPrefix = /^user:(.+)$/i.exec(raw);
      const handlePrefix = /^@(.+)$/.exec(raw);
      let intent = "handle", id = null, handle = raw, email = null, explicit = false;
      if (idPrefix) {
        explicit = true; intent = "id"; handle = null;
        id = /^\d+$/.test(idPrefix[1]) ? Number(idPrefix[1]) : null;
        if (id === null) return json({ error: "A `user:` lookup needs a numeric account id. Use @name to search handles.", code: "user_id_not_numeric" }, 400);
      } else if (handlePrefix && handlePrefix[1].includes("@")) {
        explicit = true; intent = "email"; handle = null; email = handlePrefix[1].toLowerCase();
      } else if (handlePrefix) {
        explicit = true; intent = "handle"; handle = handlePrefix[1];
      } else if (raw.includes("@")) {
        intent = "email"; handle = null; email = raw.toLowerCase();
      } else if (/^\d+$/.test(raw)) {
        intent = "ambiguous"; id = Number(raw); handle = raw;
      }

      const matched = new Map();
      const add = (user, mode) => {
        if (!matched.has(user.user_id)) matched.set(user.user_id, { user, modes: [] });
        matched.get(user.user_id).modes.push(mode);
      };
      if (id !== null) {
        const hit = F.userSearch.find((user) => user.user_id === id);
        if (hit) add(hit, "exact_id");
      }
      if (handle) {
        for (const user of F.userSearch) {
          if (String(user.username).toLowerCase().includes(handle.toLowerCase())) add(user, "handle_contains");
        }
      }
      if (email) {
        for (const user of F.userSearch) {
          if (String(user.email || "").toLowerCase().includes(email)) add(user, "email_contains");
        }
      }

      return json({
        users: [...matched.values()]
          .sort((a, b) => (a.modes.includes("exact_id") ? 0 : 1) - (b.modes.includes("exact_id") ? 0 : 1))
          .map((entry) => ({ ...entry.user, matchedOn: entry.modes })),
        query: {
          raw, intent, explicit,
          interpretations: [
            id !== null ? { kind: "id", value: id, hint: "account id" } : null,
            handle ? { kind: "handle", value: handle, hint: "handle contains" } : null,
            email ? { kind: "email", value: email, hint: "email contains" } : null,
          ].filter(Boolean),
        },
        matchMode: "contains",
      });
    }

    // R5 — the palette's bounded server half.
    if (path === "/search") {
      const term = (url.searchParams.get("q") || "").trim();
      if (term.length < 2) return json({ query: term, records: [], operations: [], truncated: false });
      const needle = term.toLowerCase();
      const sources = [];
      const records = [];
      const operations = [];

      sources.push("users");
      for (const user of F.userSearch) {
        if (String(user.username).toLowerCase().includes(needle) || String(user.user_id) === term) {
          records.push({ kind: "user", id: String(user.user_id), label: `@${user.username}`,
            detail: `Account ${user.user_id}`, to: `/users/${user.user_id}`, copyable: String(user.user_id) });
        }
      }

      if (RANK[tier] >= RANK.admin) {
        sources.push("registry");
        for (const operation of F.operations) {
          const haystack = `${operation.operationId} ${operation.displayName}`.toLowerCase();
          if (!haystack.includes(needle)) continue;
          // Anything this tier may not DISCOVER never arrives.
          if (operation.availability?.state === "unauthorized") continue;
          operations.push({
            kind: "operation", id: operation.operationId, label: operation.displayName,
            detail: operation.operationId, risk: operation.risk, availability: operation.availability,
            to: `/operations/registry?operation=${encodeURIComponent(operation.operationId)}`,
            copyable: operation.operationId,
          });
        }
        sources.push("runs");
        for (const system of F.systems) {
          const haystack = `${system.systemId} ${system.displayName}`.toLowerCase();
          if (haystack.includes(needle)) {
            records.push({ kind: "system", id: system.systemId, label: system.displayName,
              detail: system.systemId, to: `/control-plane/systems/${system.systemId}`, copyable: system.systemId });
          }
        }
      }

      return json({
        query: term,
        records: records.slice(0, 20),
        operations: operations.slice(0, 12),
        truncated: false,
        sourcesConsulted: sources,
      });
    }
    if (is(/^\/users\/[^/]+\/detail$/)) return json(F.userDetail);
    if (is(/^\/users\/[^/]+\/case-notes$/)) return json({ notes: F.caseNotes });
    if (is(/^\/users\//)) return json({ ok: true });

    if (path === "/bug-reports") {
      const severity = url.searchParams.get("severity");
      const status = url.searchParams.get("status") || "active";
      const ACTIVE = ["open", "in_progress", "needs_info", "escalated"];
      const readable = tier === "root" ? F.bugReports : F.bugReports.filter((row) => row.severity_level !== "critical");
      const inWindow = (row) => (status === "all" ? true : status === "active" ? ACTIVE.includes(row.status) : row.status === status);
      const windowed = readable.filter(inWindow);
      const matched = windowed.filter((row) => !severity || row.severity_level === severity);
      const { slice, page } = pageOf(matched);
      const severities = tier === "root" ? ["critical", "moderate", "minor"] : ["moderate", "minor"];
      return json({
        reports: slice,
        count: slice.length,
        page,
        // Counted over the whole window across every severity this tier may
        // read — NOT over the page, and NOT inside the selected tab.
        severityCounts: Object.fromEntries(severities.map((level) => [
          level, windowed.filter((row) => row.severity_level === level).length,
        ])),
        severityCountsScope: { status, severity: "all severities you may read" },
        // Scoped to what this tier may open, like the server: an admin must not
        // be shown a NEW count for a critical report only root can read.
        unviewedCount: readable.filter((row) => !row.first_viewed_at).length,
      });
    }
    if (is(/^\/bug-reports\/[^/]+$/)) return json({ report: { ...F.bugReports[0], description: "The chat pane scrolls to the bottom whenever any message arrives, including one the operator is not reading.", steps_to_reproduce: "1. Open a busy Verse chat. 2. Scroll up to read history. 3. Wait for any new message." }, comments: [{ id: "c1", author_username: "admin_operator_0", body: "Reproduced on Chrome 141 at 1440x900.", created_at: new Date().toISOString() }], events: [] });
    if (is(/^\/bug-reports\//)) return json({ ok: true });

    if (path === "/feedback") return json({
      items: F.feedbackItems,
      unviewedCount: F.feedbackItems.filter((row) => !row.first_viewed_at).length,
    });
    if (is(/^\/feedback\/[^/]+$/)) return json({ feedback: { ...F.feedbackItems[0], body: "Please add a way to pin a channel so the one I actually use is not buried under the ones I never open." }, responses: [] });
    if (is(/^\/feedback\//)) return json({ ok: true });

    if (path === "/policy/active") return json({ policy: F.activePolicy, contract: F.policyFieldSpec });
    if (path === "/policy/versions") return json({ versions: F.policyVersions });
    if (is(/^\/policy\//)) return json({ ok: true });

    if (path === "/emergency/state") return json({ state: { id: 1, state: "normal", activated_at: null, message: null } });
    if (is(/^\/emergency\//)) return json({ state: { id: 1, state: "writes_disabled", activated_at: new Date().toISOString(), message: "Fixture" } });

    if (is(/^\/system-settings\/signup-mode$/)) return json({ mode: "waitlist_only", override: "waitlist_only", envFallback: "public" });
    if (is(/^\/system-settings\/waitlist-url$/)) return json({ url: "https://join.rorasocial.com", override: "", envFallback: "https://join.rorasocial.com" });
    if (is(/^\/system-settings\/backer-claim-mode$/)) return json({ mode: "codes_only", allowedModes: ["codes_only", "hybrid", "shared_key"], override: "codes_only", envFallback: null });
    if (is(/^\/system-settings\/email-sender-mode$/)) return json({ mode: "resend", allowedModes: ["log", "resend"], override: "resend", envFallback: "log", mailHealth: { hasResendKey: true, hasFromAddress: true, fromAddress: "no-reply@rorasocial.com" } });
    if (is(/^\/mail\//)) return json({ ok: true });

    // The audience record, assembled the way the server assembles it: gaps
    // stay gaps, and days without measured activity carry nulls rather than
    // zeros.
    if (path === "/platform/audience") {
      if (RANK[tier] < RANK.admin) return json({ error: "Forbidden" }, 403);
      if (audienceOptions.tableMissing) {
        return json({
          range: { from: F.audienceSeries[0].day, to: F.audienceSeries.at(-1).day, days: 30 },
          series: [],
          coverage: { days: 30, recordedDays: 0, missingDays: 30, daysWithActivity: 0, activityAvailable: false, complete: false },
          summary: {},
          ageDistribution: null,
          availability: {
            recordTableExists: false, recordReadError: null, activityAvailable: false,
            inactiveAfterDays: 30, sessionWindowDays: 30,
            note: "The daily audience record has not been created yet.",
          },
          live: null,
        });
      }

      const days = [];
      const first = new Date(`${F.audienceSeries[0].day}T00:00:00.000Z`);
      for (let i = 0; i < 30; i += 1) {
        days.push(new Date(first.getTime() + i * 86400000).toISOString().slice(0, 10));
      }
      const byDay = new Map(F.audienceSeries.map((row) => [row.day, row]));
      const series = days.map((day) => {
        const row = byDay.get(day);
        if (!row) {
          return { day, recorded: false, newUsers: null, returningUsers: null, activeUsers: null, totalUsers: null, inactiveUsers: null };
        }
        return {
          day, recorded: true,
          newUsers: row.new_users, returningUsers: row.returning_users, activeUsers: row.active_users,
          totalUsers: row.total_users, inactiveUsers: row.inactive_users,
          averageAge: row.average_age, ageCoverage: row.age_coverage, ageBands: row.age_bands,
          activityRecorded: row.activity_recorded,
        };
      });

      const recorded = series.filter((entry) => entry.recorded);
      const withActivity = series.filter((entry) => entry.activityRecorded);
      const latest = [...recorded].reverse()[0] || null;
      const latestActivity = [...withActivity].reverse()[0] || null;
      const totals = recorded.filter((entry) => entry.totalUsers !== null);

      return json({
        range: { from: days[0], to: days.at(-1), days: days.length },
        series,
        coverage: {
          days: days.length, recordedDays: recorded.length, missingDays: days.length - recorded.length,
          daysWithActivity: withActivity.length, activityAvailable: withActivity.length > 0,
          complete: recorded.length === days.length,
        },
        summary: {
          totalUsers: latest?.totalUsers ?? null,
          totalUsersAsOf: latest?.day ?? null,
          newUsers: recorded.reduce((sum, entry) => sum + (entry.newUsers || 0), 0),
          newUsersDaysCounted: recorded.length,
          growth: totals.length >= 2 ? totals.at(-1).totalUsers - totals[0].totalUsers : null,
          returningUsers: latestActivity?.returningUsers ?? null,
          activeUsers: latestActivity?.activeUsers ?? null,
          inactiveUsers: latestActivity?.inactiveUsers ?? null,
          activityAsOf: latestActivity?.day ?? null,
          averageAge: latest?.averageAge ?? null,
          ageCoverage: latest?.ageCoverage ?? null,
        },
        ageDistribution: latest ? { day: latest.day, bands: latest.ageBands, averageAge: latest.averageAge, coverage: latest.ageCoverage } : null,
        availability: {
          recordTableExists: true, recordReadError: null,
          activityAvailable: withActivity.length > 0, inactiveAfterDays: 30, sessionWindowDays: 30,
          note: "Signup and total figures are derived from account records and can be backfilled for any past day.",
        },
        live: { day: days.at(-1), newUsers: 41, totalUsers: 45789, activeUsers: 3120, returningUsers: 2905, inactiveUsers: 42669, activityAvailable: true, partialDay: true, takenAt: new Date().toISOString() },
      });
    }

    if (path === "/platform/readiness") return json(F.readiness);
    if (is(/^\/ops\//)) return json({ dryRun: true, candidates: 14, staleMinutes: 30, reset: 0, deleted: { pending_signups: 0, email_verification_codes: 0 } });

    if (path === "/support-services") return json(F.supportServices);
    if (is(/^\/support-services\/[^/]+$/)) return json({ service: F.supportServices.services[0], policy: F.supportServices.services[0].policy, policyStore: F.supportServices.policyStore, verseCounts: F.supportServices.services[0].verseCounts });
    if (is(/^\/support-services\//)) return json({ ok: true });

    if (path === "/control-plane/overview") return json(F.controlPlaneOverview);
    if (path === "/control-plane/systems") return json({ systems: F.systems });
    if (is(/^\/control-plane\/systems\/[^/]+$/)) return json({ system: F.systems[0], health: F.health.systems[0].health, recentObservations: F.observations.slice(0, 6), recentAnomalies: F.anomalies.slice(0, 4), recentRecommendations: F.recommendations.slice(0, 3) });
    if (path === "/control-plane/operations") return json({ operations: F.operations, riskPolicy: F.riskPolicy });
    if (path === "/control-plane/contracts") return json(F.contracts);
    if (path === "/control-plane/runs") {
      const operationId = url.searchParams.get("operationId");
      const lifecycleState = url.searchParams.get("lifecycleState");
      const correlationId = url.searchParams.get("correlationId");
      const scopeRef = url.searchParams.get("scopeRef");
      const matched = (F.runs.recent || []).filter((run) => (
        (!operationId || run.operation_id === operationId)
        && (!lifecycleState || run.lifecycle_state === lifecycleState)
        && (!correlationId || run.correlation_id === correlationId)
        && (!scopeRef || run.scope_ref === scopeRef)
      ));
      const { slice, page } = pageOf(matched);
      return json({
        recent: slice,
        // `open` is returned whatever is filtered: runs needing an operator are
        // work, not history, and a filtered view must not hide them.
        open: F.runs.open || [],
        page,
        facets: {
          lifecycleStates: ["started", "executed", "completed", "cancelled", "failed_before_effect",
            "failed_after_effect", "verification_failed", "reconciliation_required", "reconciled"],
          effectStates: ["no_effect", "effect_applied", "effect_possible", "effect_unknown"],
          operations: F.operations.map((operation) => ({
            operationId: operation.operationId, displayName: operation.displayName,
          })),
        },
        appliedFilters: { operationId, lifecycleState, correlationId, scopeRef },
      });
    }
    if (is(/^\/control-plane\/runs\/\d+$/)) return json({ run: { id: 8800, operationId: F.operations[0].operationId, scopeRef: "system:moderation.queue", actorTier: "admin", startedAt: new Date().toISOString(), error: { code: "timeout" } }, outcomes: [{ outcome: "still_unknown", terminal: false, text: "Leaves the run open.", findingMinimumLength: 20 }, { outcome: "effect_confirmed", terminal: true, text: "The effect landed.", findingMinimumLength: 20 }] });
    if (path === "/control-plane/coverage") return json({ systems: F.coverage });
    if (path === "/control-plane/health") return json(F.health);
    if (path === "/control-plane/observations") return json({ observations: F.observations });
    if (path === "/control-plane/observer") return json(F.observerPayload);
    if (path === "/control-plane/anomalies") return json({ anomalies: F.anomalies });
    if (is(/^\/control-plane\/anomalies\/[^/]+$/)) return json({ anomaly: F.anomalies[0], analyses: F.analyses.slice(0, 3), recommendations: F.recommendations.slice(0, 2), observations: F.observations.slice(0, 5) });
    if (path === "/control-plane/analyses") return json({ analyses: F.analyses });
    if (path === "/control-plane/reports") return json({ reports: F.reportsList });
    if (path === "/control-plane/recommendations") return json({ recommendations: F.recommendations });
    if (is(/^\/control-plane\/recommendations\//)) return json({ ok: true });
    if (path === "/control-plane/incidents") return json(F.incidents);
    if (is(/^\/control-plane\/incidents\/[^/]+$/)) return json(F.incidentDetail);
    if (path === "/control-plane/automation") return json(F.automation);
    if (is(/^\/control-plane\/automation\//)) return json({ ok: true, decision: { decision: "condition_not_met", reason: "metric_above did not hold", conditions: [] }, evidenceGeneratedAt: new Date().toISOString() });
    if (path === "/control-plane/verses") return json(F.versesInventory);
    if (is(/^\/control-plane\/verses\/\d+\/containment$/)) return json(F.containment);
    if (is(/^\/control-plane\/verses\/\d+\/containment\//)) return json({ ok: true, verification: { evidence: {} } });
    if (is(/^\/control-plane\/verses\/\d+$/)) return json(F.verseEnvelope);
    if (is(/^\/control-plane\/verse-support\//)) return json({ note: "Request sent." });
    if (is(/^\/control-plane\/operations\/[^/]+\/(preview|execute)$/)) return json({ state: { lifecycleState: "completed", effectState: "effect_applied", lifecycleText: "Completed.", effectText: "The effect landed." }, evidence: { correlationId: "cor-1" }, result: {} });

    if (is(/^\/control-plane\/intelligence\/economics/)) return json(F.intelligenceEconomics);
    if (is(/^\/control-plane\/intelligence\/reliability/)) return json(F.intelligenceReliability);
    if (is(/^\/control-plane\/intelligence\/routing/)) return json(F.intelligenceRouting);
    if (is(/^\/control-plane\/intelligence\/health/)) return json(F.intelligenceHealth);
    if (is(/^\/control-plane\/intelligence\/accounting-gaps/)) return json(F.intelligenceGaps);
    if (is(/^\/intelligence\//)) return json({ diff: [], changedCount: 0, problems: [] });

    if (path === "/fulfillment/reservations") return json(F.reservationSearch);
    if (is(/^\/fulfillment\/reservations\/\d+$/)) return json({ ...F.reservationSearch.items[0], claim_code_prefix: "RORA", claim_code_last4: "8F2A", metadata: { backer_number: 412, source: "kickstarter", backups: ["alt_one", "alt_two"] } });
    if (is(/^\/fulfillment\/reservations\//)) return json({ pending: 318, days: 30, cohortSize: 318, cohortIds: Array.from({ length: 318 }, (_, i) => String(9000 + i)), cohortFingerprint: "b7d19f2a4c81e", sample: F.reservationSearch.items.slice(0, 3), stats: { sent: 0, failed: 0, skipped: 0 }, total: 0, accepted: 0, errors: [], found: 0, released: 0 });
    if (path === "/fulfillment/backer-codes/stats") return json(F.backerStats);
    if (is(/^\/fulfillment\//)) return json({ ...F.backerStats, codes: [], granted: false });

    unhandled.push(`${method} ${path}`);
    return json({ error: `unmocked: ${path}` }, 404);
  });

  return unhandled;
}
