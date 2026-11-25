import type { Page, Route } from "@playwright/test";

export const TEST_PORTAL_TOKEN = "test-token";

type MockReply = {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
};

type SessionConfig = {
  account: Record<string, unknown>;
  availableActions: string[];
} | null;

type MockHandlerContext = {
  path: string;
  url: URL;
  route: Route;
  request: ReturnType<Route["request"]>;
  state: Record<string, any>;
};

type MockOptions = {
  session?: SessionConfig;
  loginSucceeds?: boolean;
  customHandlers?: Array<(ctx: MockHandlerContext) => Promise<MockReply | void> | MockReply | void>;
  queuePending?: Array<Record<string, any>>;
  queueFlagged?: Array<Record<string, any>>;
  detailByKey?: Record<string, any>;
  reports?: Array<Record<string, any>>;
  auditEvents?: Array<Record<string, any>>;
  accountsByTier?: Record<string, Array<Record<string, any>>>;
  activePolicy?: Record<string, any>;
  policyVersions?: Array<Record<string, any>>;
  emergencyState?: Record<string, any>;
  stats?: { pendingReview: number; flagged: number };
  stepUpResponses?: Array<MockReply>;
};

function json(route: Route, status: number, body: unknown, headers: Record<string, string> = {}) {
  return route.fulfill({
    status,
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

function readJsonBody(route: Route) {
  const raw = route.request().postData() || "{}";
  return JSON.parse(raw);
}

export function buildSession(tier: "mod" | "admin" | "root", actions: string[], overrides: Record<string, unknown> = {}) {
  return {
    account: {
      id: `${tier}-account-id`,
      username: `${tier}_operator`,
      tier,
      status: "active",
      ...overrides,
    },
    availableActions: actions,
  };
}

// Mirrors ACTION_TIERS in backend-logic/moderationArch/privilege/privilegePolicyGate.js.
// Each tier list is a full snapshot of the actions granted to that tier (cumulative — admin
// gets everything mod gets; root gets everything admin gets).
const MOD_ACTIONS = [
  "review_queue",
  "clear_content",
  "soft_hide_content",
  "quarantine_content",
  "remove_content",
  "restore_content_own",
  "handle_reports",
  "escalate_report",
  "resolve_report",
  "temp_restrict_user_short",
  "temp_restrict_user_long",
  "ban_user",
  "suspend_user",
  "lift_own_ban",
  "view_user_history",
  "view_user_case_notes",
  "add_user_case_note",
  "pin_user_case_note",
  "batch_action",
  "review_appeals",
  "action_appeal_own",
  "view_own_audit",
  "view_moderation_stats",
];

const ADMIN_ONLY_ADDITIONS = [
  "restore_content_any",
  "override_decision",
  "lift_any_ban",
  "delete_user_case_note",
  "assign_queue_items",
  "action_appeal",
  "review_bug_reports",
  "escalate_bug_to_root",
  "comment_on_bug",
  "mark_bug_resolved",
  "review_feedback",
  "respond_to_feedback",
  "close_feedback",
  "generate_transparency_report",
  "view_mod_performance",
  "reverse_mod_decision",
  "promote_mod",
  "revoke_mod",
  "manage_mods",
  "view_mod_audit",
  "adjust_policy_thresholds",
  "force_account_suspend",
  "reset_privileged_credentials",
  "revoke_sessions",
  "execute_username_import",
  "execute_username_processing",
  "view_username_reservations",
  "reissue_username_claim_code",
  "execute_username_release_sweep",
  "view_backer_fulfillment",
  "revoke_backer_code",
  "cleanup_backer_code_reservations",
  "grant_backer_badge_manual",
  "view_platform_health",
  "view_platform_audience",
  "view_platform_growth",
  "view_support_services",
  "patch_support_service_policy",
  "run_ops_reap_embed_jobs",
  "run_ops_cleanup_auth_onboarding",
  "view_user_mod_record",
  // Admin level in privilegePolicyGate.js (#2797 sidebar check).
  "view_takedown_requests",
  "view_held_texts",
];

const ROOT_ONLY_ADDITIONS = [
  "erase_user",
  "reverse_admin_decision",
  "promote_admin",
  "revoke_admin",
  "manage_admins",
  "view_full_audit",
  "view_admin_root_audit",
  "create_policy_version",
  "activate_policy",
  "platform_kill_switch",
  "configure_portal_path",
  "configure_signup_mode",
  "configure_waitlist_url",
  "configure_backer_claim_mode",
  "configure_email_sender_mode",
  "send_test_email",
  "set_ip_allowlist",
  "mass_session_revoke",
  "export_audit",
  "backfill_moderation",
  "execute_username_confirmation_blast",
  "execute_username_reopen_blast",
  "generate_backer_code_batch",
  "view_platform_config",
];

export const ACTIONS = {
  mod: [...MOD_ACTIONS],
  admin: [...MOD_ACTIONS, ...ADMIN_ONLY_ADDITIONS],
  root: [...MOD_ACTIONS, ...ADMIN_ONLY_ADDITIONS, ...ROOT_ONLY_ADDITIONS],
};

export const defaultQueueItem = {
  id: 1,
  subject_type: "post",
  subject_id: "post-1",
  origin_architecture: "main",
  verse_type: null,
  owner_user_id: 44,
  owner_subaccount_id: null,
  visibility_state: "visible",
  decision_state: "pending_review",
  reason_codes: ["spam"],
  confidence_scores: { spam: 0.92 },
  policy_version: "1.0.0",
  actioned_by: null,
  created_at: "2026-03-16T10:00:00.000Z",
  updated_at: "2026-03-16T10:15:00.000Z",
};

export const defaultReport = {
  id: 100,
  reporter_user_id: 52,
  reporter_subaccount_id: null,
  subject_type: "post",
  subject_id: "post-1",
  origin_architecture: "main",
  verse_type: null,
  reason_code: "spam",
  details: "Repeated promotional content",
  status: "open",
  resolved_by: null,
  resolved_at: null,
  created_at: "2026-03-16T10:20:00.000Z",
};

export const defaultDetail = {
  reviewVersion: "a".repeat(64),
  modState: defaultQueueItem,
  rawContent: {
    subject_type: "post",
    subject_id: "post-1",
    origin_architecture: "main",
    verse_type: null,
    user_id: 44,
    verse_subaccount_id: null,
    content_kind: "main_post",
    text_payload: "This is the raw content body used in the test subject.",
    media_payload: null,
    metadata_snapshot: {
      post_id: "post-1",
    },
    created_at: "2026-03-16T10:00:00.000Z",
  },
  auditTrail: [
    {
      id: 1,
      subject_type: "post",
      subject_id: "post-1",
      event_type: "auto_flagged",
      actor_type: "system",
      actor_id: null,
      previous_state: null,
      new_state: { visibility: "visible", decision: "pending_review" },
      reason_codes: ["spam"],
      policy_version: "1.0.0",
      ip_address: null,
      session_id: null,
      created_at: "2026-03-16T10:05:00.000Z",
    },
  ],
  reports: [defaultReport],
};

const defaultPolicy = {
  id: 1,
  version: "1.0.0",
  policy_config: {
    autoFlagThresholds: { reportCount: 3, confidenceScore: 0.8 },
    autoQuarantineThresholds: { reportCount: 5, confidenceScore: 0.92 },
    rateLimits: { postsPerHour: 12, commentsPerHour: 24, messagesPerMinute: 8 },
  },
  is_active: true,
  created_at: "2026-03-16T00:00:00.000Z",
  activated_at: "2026-03-16T00:15:00.000Z",
};

export async function installPortalMock(page: Page, options: MockOptions = {}) {
  const state: Record<string, any> = {
    session: options.session ?? null,
    loginSucceeds: options.loginSucceeds ?? false,
    customHandlers: options.customHandlers ?? [],
    queuePending: options.queuePending ?? [structuredClone(defaultQueueItem)],
    queueFlagged: options.queueFlagged ?? [],
    detailByKey: options.detailByKey ?? { "post:post-1": structuredClone(defaultDetail) },
    reports: options.reports ?? [structuredClone(defaultReport)],
    auditEvents: options.auditEvents ?? [],
    accountsByTier: options.accountsByTier ?? {
      mod: [
        {
          id: "mod-account-id",
          username: "mod_operator",
          tier: "mod",
          status: "active",
          promoted_by: "root-account-id",
          created_at: "2026-03-15T12:00:00.000Z",
          last_login_at: "2026-03-16T11:00:00.000Z",
        },
      ],
      admin: [
        {
          id: "admin-account-id",
          username: "admin_operator",
          tier: "admin",
          status: "active",
          promoted_by: "root-account-id",
          created_at: "2026-03-15T11:00:00.000Z",
          last_login_at: "2026-03-16T09:30:00.000Z",
        },
      ],
      root: [
        {
          id: "root-account-id",
          username: "root_operator",
          tier: "root",
          status: "active",
          promoted_by: "root-account-id",
          created_at: "2026-03-14T09:00:00.000Z",
          last_login_at: "2026-03-16T08:00:00.000Z",
        },
      ],
    },
    activePolicy: options.activePolicy ?? structuredClone(defaultPolicy),
    policyVersions: options.policyVersions ?? [
      structuredClone(defaultPolicy),
      {
        id: 2,
        version: "1.1.0",
        policy_config: { autoFlagThresholds: { reportCount: 2, confidenceScore: 0.75 } },
        is_active: false,
        created_at: "2026-03-16T05:00:00.000Z",
        activated_at: null,
      },
    ],
    emergencyState: options.emergencyState ?? {
      id: 1,
      state: "normal",
      activated_by: null,
      activated_at: null,
      message: null,
      updated_at: "2026-03-16T00:00:00.000Z",
    },
    stats: options.stats ?? {
      pendingReview: 1,
      flagged: 0,
    },
    stepUpResponses: [...(options.stepUpResponses ?? [{ status: 200, body: { stepUpToken: "step-up-token", expiresIn: 300 } }])],
  };

  await page.route(`**/p/${TEST_PORTAL_TOKEN}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(`/p/${TEST_PORTAL_TOKEN}`, "");

    if (request.resourceType() === "document" || path.startsWith("/assets/")) {
      return route.continue();
    }

    if (!path.startsWith("/")) {
      return route.continue();
    }

    for (const handler of state.customHandlers) {
      const response = await handler({ path, url, route, request, state });
      if (response) {
        return json(route, response.status ?? 200, response.body ?? {}, response.headers);
      }
    }

    if (path === "/csrf" && request.method() === "GET") {
      return json(route, 200, { ok: true, token: "csrf-token" }, { "set-cookie": "priv_csrf=csrf-token; Path=/p/test-token;" });
    }

    if (path === "/auth/me" && request.method() === "GET") {
      return state.session
        ? json(route, 200, { account: state.session.account, availableActions: state.session.availableActions })
        : json(route, 401, { error: "Unauthorized" });
    }

    if (path === "/auth/login" && request.method() === "POST") {
      if (!state.loginSucceeds) {
        return json(route, 401, { error: "Invalid credentials" });
      }

      const body = readJsonBody(route);
      state.session = buildSession("mod", ACTIONS.mod, { username: body.username || "mod_operator" });
      return json(route, 200, { account: state.session.account, tier: state.session.account.tier });
    }

    if (path === "/auth/logout" && request.method() === "POST") {
      state.session = null;
      return json(route, 200, { ok: true });
    }

    if (path === "/auth/step-up" && request.method() === "POST") {
      const nextResponse = state.stepUpResponses.length
        ? state.stepUpResponses.shift()
        : { status: 200, body: { stepUpToken: "step-up-token", expiresIn: 300 } };
      return json(route, nextResponse.status ?? 200, nextResponse.body ?? {});
    }

    if (path === "/stats" && request.method() === "GET") {
      return json(route, 200, state.stats);
    }

    if (path === "/queue/pending" && request.method() === "GET") {
      return json(route, 200, { items: state.queuePending, count: state.queuePending.length });
    }

    if (path === "/queue/flagged" && request.method() === "GET") {
      return json(route, 200, { items: state.queueFlagged, count: state.queueFlagged.length });
    }

    if (path.startsWith("/queue/item/") && request.method() === "GET") {
      const key = path.replace("/queue/item/", "").split("/").join(":");
      return json(route, 200, state.detailByKey[key] || structuredClone(defaultDetail));
    }

    if (path === "/actions/batch" && request.method() === "POST") {
      const body = readJsonBody(route);
      const itemKeys = new Set(
        Array.isArray(body.items)
          ? body.items.map((entry: Record<string, any>) => `${entry.subjectType}:${entry.subjectId}`)
          : [],
      );

      state.queuePending = state.queuePending.filter(
        (entry: Record<string, any>) => !itemKeys.has(`${entry.subject_type}:${entry.subject_id}`),
      );
      state.queueFlagged = state.queueFlagged.filter(
        (entry: Record<string, any>) => !itemKeys.has(`${entry.subject_type}:${entry.subject_id}`),
      );

      return json(route, 200, {
        processed: itemKeys.size,
        failed: 0,
        action: body.action,
      });
    }

    if (path.startsWith("/actions/") && request.method() === "POST") {
      const body = readJsonBody(route);
      const updated = {
        ...state.queuePending[0],
        subject_type: body.subjectType,
        subject_id: body.subjectId,
        reason_codes: body.reasonCodes || state.queuePending[0].reason_codes,
      };

      if (path === "/actions/quarantine") {
        updated.visibility_state = "quarantined";
        updated.decision_state = "pending_review";
      }
      if (path === "/actions/remove") {
        updated.visibility_state = "removed";
        updated.decision_state = "actioned";
      }
      if (path === "/actions/soft-hide") {
        updated.visibility_state = "soft_hidden";
        updated.decision_state = "actioned";
      }
      if (path === "/actions/clear" || path === "/actions/restore") {
        updated.visibility_state = "visible";
        updated.decision_state = "clean";
      }

      state.queuePending = state.queuePending.map((entry: Record<string, any>) =>
        entry.subject_id === body.subjectId ? updated : entry,
      );
      state.detailByKey[`${body.subjectType}:${body.subjectId}`].modState = updated;
      return json(route, 200, { updated });
    }

    if (path === "/reports" && request.method() === "GET") {
      const status = url.searchParams.get("status");
      const reports = status ? state.reports.filter((entry: Record<string, any>) => entry.status === status) : state.reports;
      return json(route, 200, { reports });
    }

    if (/^\/reports\/\d+$/.test(path) && request.method() === "GET") {
      const reportId = Number(path.split("/")[2]);
      const report = state.reports.find((entry: Record<string, any>) => entry.id === reportId);
      return report ? json(route, 200, { report }) : json(route, 404, { error: "Report not found" });
    }

    if (/^\/reports\/\d+\/resolve$/.test(path) && request.method() === "POST") {
      const reportId = Number(path.split("/")[2]);
      const body = readJsonBody(route);
      state.reports = state.reports.map((entry: Record<string, any>) =>
        entry.id === reportId
          ? {
              ...entry,
              status: body.action === "action" ? "resolved_action" : "resolved_no_action",
            }
          : entry,
      );
      return json(route, 200, { report: state.reports.find((entry: Record<string, any>) => entry.id === reportId) });
    }

    if (/^\/reports\/\d+\/escalate$/.test(path) && request.method() === "POST") {
      const reportId = Number(path.split("/")[2]);
      state.reports = state.reports.map((entry: Record<string, any>) =>
        entry.id === reportId ? { ...entry, status: "escalated" } : entry,
      );
      return json(route, 200, { report: state.reports.find((entry: Record<string, any>) => entry.id === reportId) });
    }

    if (path === "/audit" && request.method() === "GET") {
      return json(route, 200, { events: state.auditEvents });
    }

    if (path === "/accounts" && request.method() === "GET") {
      const tier = url.searchParams.get("tier") || "mod";
      return json(route, 200, { accounts: state.accountsByTier[tier] || [] });
    }

    if (path === "/accounts/create" && request.method() === "POST") {
      const body = readJsonBody(route);
      const nextAccount = {
        id: `${body.tier}-created-id`,
        username: body.username,
        tier: body.tier,
        status: "active",
        promoted_by: state.session?.account?.id || "root-account-id",
        created_at: "2026-03-16T12:00:00.000Z",
        last_login_at: null,
      };
      state.accountsByTier[body.tier] = [nextAccount, ...(state.accountsByTier[body.tier] || [])];
      return json(route, 201, { account: { id: nextAccount.id, username: nextAccount.username, tier: nextAccount.tier }, totpSecret: "TESTSECRET123456" });
    }

    if (/^\/accounts\/[^/]+\/suspend$/.test(path) && request.method() === "POST") {
      return json(route, 200, { suspended: true });
    }

    if (/^\/accounts\/[^/]+\/revoke$/.test(path) && request.method() === "POST") {
      return json(route, 200, { revoked: true });
    }

    if (/^\/accounts\/[^/]+\/reset-credentials$/.test(path) && request.method() === "POST") {
      const body = readJsonBody(route);
      return json(route, 200, { reset: true, newTotpSecret: body.resetTotp ? "NEWTOTPSECRET" : null });
    }

    if (path === "/policy/active" && request.method() === "GET") {
      return json(route, 200, { policy: state.activePolicy });
    }

    if (path === "/policy/versions" && request.method() === "GET") {
      return json(route, 200, { versions: state.policyVersions });
    }

    if (path === "/policy/create" && request.method() === "POST") {
      const body = readJsonBody(route);
      const nextVersion = {
        id: state.policyVersions.length + 1,
        version: body.version,
        policy_config: body.policyConfig,
        is_active: false,
        created_at: "2026-03-16T13:00:00.000Z",
        activated_at: null,
      };
      state.policyVersions = [nextVersion, ...state.policyVersions];
      return json(route, 201, { policyVersion: nextVersion });
    }

    if (/^\/policy\/\d+\/activate$/.test(path) && request.method() === "POST") {
      const policyId = Number(path.split("/")[2]);
      state.policyVersions = state.policyVersions.map((entry: Record<string, any>) => ({
        ...entry,
        is_active: entry.id === policyId,
      }));
      state.activePolicy = state.policyVersions.find((entry: Record<string, any>) => entry.id === policyId);
      return json(route, 200, { activated: state.activePolicy });
    }

    if (path === "/emergency/state" && request.method() === "GET") {
      return json(route, 200, { state: state.emergencyState });
    }

    if (path === "/emergency/writes-disabled" && request.method() === "POST") {
      const body = readJsonBody(route);
      state.emergencyState = {
        ...state.emergencyState,
        state: "writes_disabled",
        message: body.message || null,
        activated_at: "2026-03-16T14:00:00.000Z",
      };
      return json(route, 200, { state: state.emergencyState });
    }

    if (path === "/emergency/full-lockdown" && request.method() === "POST") {
      const body = readJsonBody(route);
      state.emergencyState = {
        ...state.emergencyState,
        state: "full_lockdown",
        message: body.message || null,
        activated_at: "2026-03-16T14:05:00.000Z",
      };
      return json(route, 200, { state: state.emergencyState });
    }

    if (path === "/emergency/deactivate" && request.method() === "POST") {
      state.emergencyState = {
        ...state.emergencyState,
        state: "normal",
        message: null,
      };
      return json(route, 200, { state: state.emergencyState });
    }

    if (path === "/emergency/mass-revoke-sessions" && request.method() === "POST") {
      return json(route, 200, { revoked: true });
    }

    return json(route, 404, { error: `Unhandled mock path: ${path}` });
  });

  return state;
}

export async function gotoPortal(page: Page, path = "/") {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  await page.goto(`/p/${TEST_PORTAL_TOKEN}${normalizedPath}`);
}
