// R3 — the privileged LIST endpoints, in isolation.
//
// F-15/F-16/F-17: filtering, counting and faceting were happening in the
// browser over the page it happened to hold. "Origin: Verse" filtered fifty
// loaded rows and then reported "3 items loaded"; the Audit log's dropdowns
// were `new Set(events.map(...))` over one page, so an action from yesterday
// was not offered at all; the bug-report severity summary was computed inside
// the severity tab, so the Critical tab necessarily said "Moderate 0, Minor 0".
//
// These tests assert the SERVER side of the repair: that every filter reaches
// the store as a predicate applied before pagination, that facets come from the
// declared vocabulary rather than the data, that counts describe the matching
// set, and that a caller cannot smuggle anything past the parsers.
//
// Mounted with stubbed services. No database, no schedulers, no provider work.

import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const state = {
    tier: "root",
    queueCalls: [],
    auditCalls: [],
    bugCalls: [],
    queueResult: { items: [], total: 0, hasMore: false, sortScope: "dataset" },
    auditResult: { events: [], total: 0 },
    bugListing: { reports: [], total: 0 },
    audienceCalls: [],
    audienceRange: {
      range: { from: "2026-08-09", to: "2026-09-07", days: 30 },
      series: [],
      coverage: { days: 30, recordedDays: 0, missingDays: 30, daysWithActivity: 0, activityAvailable: false, complete: false },
      summary: { totalUsers: null, newUsers: null, activeUsers: null, returningUsers: null, inactiveUsers: null },
      ageDistribution: null,
      availability: { recordTableExists: true, recordReadError: null, activityAvailable: false, inactiveAfterDays: 30, sessionWindowDays: 30, note: "…" },
    },
    audienceLive: { day: "2026-09-07", newUsers: 3, totalUsers: 120, partialDay: true },
    growthCalls: [],
    growthPayload: {
      range: { from: "2026-08-14", to: "2026-09-12", days: 30 },
      series: [],
      period: { days: 30, newInRange: 0, totalAtStart: 40, totalAtEnd: 40 },
      summary: { totalAccounts: 40, newToday: 0 },
      active: { online15m: 2 },
      channels: [],
      recent: [],
      takenAt: "2026-09-12T18:00:00.000Z",
      availability: { computedOnRead: true, liveTopic: "growth" },
    },
    bugCounts: { critical: 4, moderate: 11, minor: 27 },
  };
  return { state };
});

// A chainable no-row stub. Deliberately answers EMPTY rather than throwing:
// what is under test is the route's own parsing, authority filtering and
// response shape, and a throwing client would hide all three behind a 500.
//
// The builder is thenable at EVERY link, exactly like PostgREST's: a chain that
// is only awaitable at its end lets a route that forgot to await silently
// destructure the builder itself, and the first version of this stub did
// exactly that and threw a bare function.
vi.mock("../shared/db.js", () => {
  const EMPTY = { data: [], error: null, count: 0 };
  const builder = new Proxy(function noop() {}, {
    apply: () => builder,
    get(_target, prop) {
      if (prop === "then") return (resolve) => resolve(EMPTY);
      if (prop === "maybeSingle" || prop === "single") {
        return async () => ({ data: null, error: null, count: 0 });
      }
      if (prop === "catch") return () => builder;
      if (prop === "finally") return () => builder;
      return () => builder;
    },
  });
  return { supabase: { from: () => builder, rpc: () => builder } };
});

vi.mock("../moderationArch/privilege/privilegeSessionMiddleware.js", () => ({
  default: (req, _res, next) => {
    req.privilegedActor = {
      id: "11111111-1111-4111-8111-111111111111",
      username: "operator",
      tier: mocks.state.tier,
      status: "active",
    };
    req.privilegedSession = { id: "22222222-2222-4222-8222-222222222222" };
    next();
  },
  cookieOptions: {},
  getCookieName: () => "priv_session",
}));
vi.mock("../moderationArch/moderation/repository.js", () => ({
  listByDecisionState: vi.fn(async (decisionState, options) => {
    mocks.state.queueCalls.push({ decisionState, options });
    return mocks.state.queueResult;
  }),
  getSubjectState: vi.fn(async () => null),
  listReportsForSubject: vi.fn(async () => []),
  upsertSubjectState: vi.fn(async () => ({})),
  updateSubjectState: vi.fn(async () => ({})),
  listPolicyVersions: vi.fn(async () => []),
  createPolicyVersion: vi.fn(async () => ({})),
  activatePolicyVersion: vi.fn(async () => ({})),
}));
vi.mock("../moderationArch/privilege/privilegeAuditService.js", async () => {
  const actual = await vi.importActual("../moderationArch/privilege/privilegeAuditService.js");
  return {
    ...actual,
    recordAuditEvent: vi.fn(async () => {}),
    recordAuditEventRequired: vi.fn(async () => ({ ok: true })),
    getAuditEvents: vi.fn(async (filters) => {
      mocks.state.auditCalls.push({ scope: "all", filters });
      return mocks.state.auditResult;
    }),
    getModerationAuditEvents: vi.fn(async (filters) => {
      mocks.state.auditCalls.push({ scope: "moderation", filters });
      return mocks.state.auditResult;
    }),
    getAuditByActor: vi.fn(async (actorId, filters) => {
      mocks.state.auditCalls.push({ scope: "own", actorId, filters });
      return mocks.state.auditResult;
    }),
  };
});
vi.mock("../roraArch/services/audienceMetricsService.js", () => ({
  getAudienceRange: vi.fn(async (options) => {
    mocks.state.audienceCalls.push({ kind: "range", options });
    return mocks.state.audienceRange;
  }),
  getLiveToday: vi.fn(async (options) => {
    mocks.state.audienceCalls.push({ kind: "live", options });
    return mocks.state.audienceLive;
  }),
}));
vi.mock("../roraArch/services/platformGrowthService.js", () => ({
  getPlatformGrowth: vi.fn(async (options) => {
    mocks.state.growthCalls.push(options);
    if (mocks.state.growthPayload instanceof Error) throw mocks.state.growthPayload;
    return mocks.state.growthPayload;
  }),
  getRecentSignups: vi.fn(async (options) => {
    mocks.state.growthCalls.push({ recent: true, ...options });
    return { recent: [{ id: 40, username: "newest", createdAt: "2026-09-12T17:59:00.000Z", channel: "password" }], identifiable: true };
  }),
}));
vi.mock("../moderationArch/bugReport/bugReportService.js", async () => {
  const actual = await vi.importActual("../moderationArch/bugReport/bugReportService.js");
  return {
    ...actual,
    getBugReports: vi.fn(async (filters, tier) => {
      mocks.state.bugCalls.push({ kind: "list", filters, tier });
      return mocks.state.bugListing;
    }),
    countBugReportsBySeverity: vi.fn(async (filters, tier) => {
      mocks.state.bugCalls.push({ kind: "count", filters, tier });
      return mocks.state.bugCounts;
    }),
  };
});

const { default: privilegeRouter } = await import("../moderationArch/privilege/privilegeRouter.js");
const { ALL_SUBJECT_TYPES, ALL_REASON_CODES, EMITTED_REASON_CODES, PRIV_AUDIT_ACTIONS, PRIV_AUDIT_TARGETS } =
  await import("../moderationArch/shared/contracts.js");
const { MAX_PAGE_SIZE } = await import("../moderationArch/privilege/privQueryContract.js");

function buildApp() {
  const app = express();
  app.use(cookieParser());
  app.use(express.json());
  app.use("/priv", privilegeRouter);
  return app;
}

const app = buildApp();

beforeEach(() => {
  mocks.state.tier = "root";
  mocks.state.queueCalls = [];
  mocks.state.auditCalls = [];
  mocks.state.bugCalls = [];
  mocks.state.queueResult = { items: [], total: 0, hasMore: false, sortScope: "dataset" };
  mocks.state.auditResult = { events: [], total: 0 };
  mocks.state.bugListing = { reports: [], total: 0 };
  mocks.state.audienceCalls = [];
  mocks.state.growthCalls = [];
  mocks.state.bugCounts = { critical: 4, moderate: 11, minor: 27 };
});

// ─── F-15: the queue ────────────────────────────────────────────────────────

describe("queue list contract", () => {
  test("every filter reaches the store, not the browser", async () => {
    const response = await request(app).get(
      "/priv/queue/pending?subjectType=post&origin=verse&reasonCode=" +
      encodeURIComponent(ALL_REASON_CODES[0]) + "&sort=time-asc&limit=25&offset=50",
    );

    expect(response.status).toBe(200);
    const call = mocks.state.queueCalls.at(-1);
    expect(call.options).toMatchObject({
      subjectType: "post",
      origin: "verse",
      reasonCode: ALL_REASON_CODES[0],
      sort: "time-asc",
      limit: 25,
      offset: 50,
    });
  });

  test("a filter value outside the vocabulary is dropped, never forwarded", async () => {
    await request(app).get("/priv/queue/pending?origin=everywhere&subjectType=../../etc&reasonCode=made_up");
    const call = mocks.state.queueCalls.at(-1);
    expect(call.options.origin).toBeNull();
    expect(call.options.subjectType).toBeNull();
    expect(call.options.reasonCode).toBeNull();
  });

  test("an unknown sort falls back to the default rather than reaching the store", async () => {
    await request(app).get("/priv/queue/pending?sort=confidence-desc");
    // Confidence sorting is not supported until the prepared migration is
    // applied; the route must not pass a key the repository would have to guess
    // at.
    expect(mocks.state.queueCalls.at(-1).options.sort).toBe("time-desc");
  });

  test("the page limit is clamped", async () => {
    await request(app).get("/priv/queue/pending?limit=99999");
    expect(mocks.state.queueCalls.at(-1).options.limit).toBe(MAX_PAGE_SIZE);
  });

  test("facets are the DECLARED vocabulary, not what is on the page", async () => {
    mocks.state.queueResult = {
      items: [{ id: 1, subject_type: "post", origin_architecture: "main", reason_codes: ["spam"] }],
      total: 1, hasMore: false, sortScope: "dataset",
    };
    const response = await request(app).get("/priv/queue/pending");
    expect(response.body.facets.subjectTypes).toEqual([...ALL_SUBJECT_TYPES]);
    // Media safety: queue rows carry worker-emitted codes too (violent_imagery,
    // coverage_incomplete, the restricted child-safety set), so the queue's
    // declared vocabulary is the EMITTED one; reports keep the reportable one.
    expect(response.body.facets.reasonCodes).toEqual([...EMITTED_REASON_CODES]);
    expect(response.body.facets.reasonCodes).toEqual(expect.arrayContaining([...ALL_REASON_CODES, "violent_imagery", "csam_match"]));
    expect(response.body.facets.origins).toEqual(["main", "verse"]);
    // The single row on the page must not have narrowed the offered options.
    expect(response.body.facets.reasonCodes.length).toBeGreaterThan(1);
  });

  test("the total describes the matching set and the page describes the page", async () => {
    mocks.state.queueResult = {
      items: new Array(50).fill({ id: 1 }), total: 812, hasMore: true, sortScope: "dataset",
    };
    const response = await request(app).get("/priv/queue/pending?limit=50");
    expect(response.body.count).toBe(50);
    expect(response.body.page).toMatchObject({ returned: 50, total: 812, totalIsKnown: true, hasMore: true });
  });

  test("an unknown total is reported as unknown, not as zero", async () => {
    mocks.state.queueResult = {
      items: new Array(50).fill({ id: 1 }), total: null, hasMore: true, sortScope: "dataset",
    };
    const response = await request(app).get("/priv/queue/pending?limit=50");
    expect(response.body.page.total).toBeNull();
    expect(response.body.page.totalIsKnown).toBe(false);
  });

  test("sortScope is surfaced so the UI can say what the sort covers", async () => {
    mocks.state.queueResult = { items: [], total: 0, hasMore: false, sortScope: "page" };
    const response = await request(app).get("/priv/queue/pending");
    expect(response.body.sortScope).toBe("page");
  });

  test("the applied filters are echoed so the UI shows what is actually in force", async () => {
    const response = await request(app).get("/priv/queue/pending?origin=verse&origin=main");
    // Express gives an array for a repeated key; the parser must not accept it
    // as a vocabulary member.
    expect(response.body.appliedFilters.origin).toBeNull();
  });

  test("flagged applies the same contract to a different decision state", async () => {
    const response = await request(app).get("/priv/queue/flagged?origin=main");
    expect(response.status).toBe(200);
    expect(mocks.state.queueCalls.at(-1).decisionState).toBe("flagged");
    expect(mocks.state.queueCalls.at(-1).options.origin).toBe("main");
    expect(response.body.facets.origins).toEqual(["main", "verse"]);
  });

  test("a mod may read the queue; the contract is the same at every tier", async () => {
    mocks.state.tier = "mod";
    const response = await request(app).get("/priv/queue/pending");
    expect(response.status).toBe(200);
    expect(response.body.facets).toBeTruthy();
  });
});

// ─── F-16: the audit log ────────────────────────────────────────────────────

describe("audit list contract", () => {
  test("root reads the full scope with every filter forwarded", async () => {
    const action = Object.values(PRIV_AUDIT_ACTIONS)[0];
    const target = Object.values(PRIV_AUDIT_TARGETS)[0];
    const response = await request(app).get(
      `/priv/audit?actionType=${action}&targetType=${target}&targetId=user%3A1234` +
      "&actorTier=admin&since=2026-09-01&until=2026-09-06&limit=100",
    );

    expect(response.status).toBe(200);
    expect(response.body.scope).toBe("all");
    const call = mocks.state.auditCalls.at(-1);
    expect(call.scope).toBe("all");
    expect(call.filters).toMatchObject({
      actionType: action,
      targetType: target,
      targetId: "user:1234",
      actorTier: "admin",
      since: "2026-09-01T00:00:00.000Z",
      until: "2026-09-06T00:00:00.000Z",
    });
  });

  test("facets are the declared vocabulary, covering every emittable action", async () => {
    const response = await request(app).get("/priv/audit");
    for (const action of Object.values(PRIV_AUDIT_ACTIONS)) {
      expect(response.body.facets.actionTypes).toContain(action);
    }
    expect(response.body.facets.actorTiers).toEqual(["mod", "admin", "root"]);
  });

  test("an admin gets the moderation scope, and its facets do not offer records it cannot read", async () => {
    mocks.state.tier = "admin";
    const response = await request(app).get("/priv/audit");
    expect(response.body.scope).toBe("moderation");
    // A filter offered but unreadable is worse than one not offered: the
    // operator would read an empty result as "this never happened".
    expect(response.body.facets.actionTypes.length)
      .toBeLessThan(Object.values(PRIV_AUDIT_ACTIONS).length);
    for (const action of response.body.facets.actionTypes) {
      expect(Object.values(PRIV_AUDIT_ACTIONS)).toContain(action);
    }
  });

  test("a malformed target id is refused rather than sanitised into a different lookup", async () => {
    await request(app).get("/priv/audit?targetId=user%3A1234%2Cuser%3A5678");
    expect(mocks.state.auditCalls.at(-1).filters.targetId).toBeNull();
  });

  test("an unparseable instant is dropped rather than becoming an epoch bound", async () => {
    await request(app).get("/priv/audit?since=last%20tuesday");
    // `new Date(null)` is the epoch — a silently wrong window that would return
    // everything and look like it worked.
    expect(mocks.state.auditCalls.at(-1).filters.since).toBeNull();
  });

  test("a mod reads only their own record, and it is filtered by their id", async () => {
    mocks.state.tier = "mod";
    const response = await request(app).get("/priv/audit");
    expect(response.body.scope).toBe("own");
    const call = mocks.state.auditCalls.at(-1);
    // The actor id is bound by the ROUTE from the session, never taken from the
    // query — a scope label must not become a way to read someone else's log.
    expect(call.actorId).toBe("11111111-1111-4111-8111-111111111111");
  });

  test("an actorAccountId parameter cannot widen a narrower scope", async () => {
    mocks.state.tier = "mod";
    await request(app).get("/priv/audit?actorAccountId=99999999-9999-4999-8999-999999999999");
    const call = mocks.state.auditCalls.at(-1);
    expect(call.actorId).toBe("11111111-1111-4111-8111-111111111111");
    expect(call.filters.actorAccountId).toBeUndefined();
  });

  test("the page block carries the matching total", async () => {
    mocks.state.auditResult = { events: new Array(100).fill({ id: 1 }), total: 4820 };
    const response = await request(app).get("/priv/audit?limit=100");
    expect(response.body.page).toMatchObject({ returned: 100, total: 4820, hasMore: true });
  });
});

// ─── F-17: the bug-report severity summary ──────────────────────────────────

describe("bug report list contract", () => {
  test("severity counts come from the server across every severity the tier may read", async () => {
    const response = await request(app).get("/priv/bug-reports?severity=critical&status=active");
    expect(response.status).toBe(200);

    const countCall = mocks.state.bugCalls.find((call) => call.kind === "count");
    expect(countCall).toBeTruthy();
    // The severity TAB must not narrow the SUMMARY — that is the whole defect.
    expect(countCall.filters.severity).toBeUndefined();
    expect(countCall.filters.status).toBe("active");
    expect(response.body.severityCounts).toEqual({ critical: 4, moderate: 11, minor: 27 });
  });

  test("the list is still scoped to the selected tab", async () => {
    await request(app).get("/priv/bug-reports?severity=critical");
    const listCall = mocks.state.bugCalls.find((call) => call.kind === "list");
    expect(listCall.filters.severity).toBe("critical");
  });

  test("a severity outside the vocabulary is dropped rather than forwarded", async () => {
    await request(app).get("/priv/bug-reports?severity=catastrophic");
    expect(mocks.state.bugCalls.find((call) => call.kind === "list").filters.severity).toBeNull();
  });

  test('"all statuses" widens the window instead of matching a status literally', async () => {
    // `status = 'all'` as an equality predicate matches nothing, and the screen
    // would show an empty list that reads as "no bug reports at all".
    await request(app).get("/priv/bug-reports?status=all");
    expect(mocks.state.bugCalls.find((call) => call.kind === "list").filters.status).toBeUndefined();
    expect(mocks.state.bugCalls.find((call) => call.kind === "count").filters.status).toBe("all");
  });

  test("an unknown status window falls back to active for BOTH the list and the counts", async () => {
    await request(app).get("/priv/bug-reports?status=whatever");
    expect(mocks.state.bugCalls.find((call) => call.kind === "list").filters.status).toBe("active");
    expect(mocks.state.bugCalls.find((call) => call.kind === "count").filters.status).toBe("active");
  });

  test("the summary states what it counts, so it cannot be read as a platform total", async () => {
    const response = await request(app).get("/priv/bug-reports?status=resolved");
    expect(response.body.severityCountsScope).toMatchObject({ status: "resolved" });
  });

  test("counts are tier-scoped by the same rule as the list", async () => {
    mocks.state.tier = "admin";
    await request(app).get("/priv/bug-reports");
    const countCall = mocks.state.bugCalls.find((call) => call.kind === "count");
    const listCall = mocks.state.bugCalls.find((call) => call.kind === "list");
    expect(countCall.tier).toBe("admin");
    expect(listCall.tier).toBe("admin");
  });

  test("count is the page length, page.total is the set, severityCounts is the breakdown", async () => {
    mocks.state.bugListing = { reports: [{ id: 1 }, { id: 2 }], total: 42 };
    const response = await request(app).get("/priv/bug-reports");
    expect(response.body.count).toBe(2);
    expect(response.body.page).toMatchObject({ returned: 2, total: 42, totalIsKnown: true });
    expect(response.body.severityCounts).toEqual({ critical: 4, moderate: 11, minor: 27 });
  });

  test("an unknown total is reported as unknown rather than as an empty set", async () => {
    mocks.state.bugListing = { reports: [{ id: 1 }], total: null };
    const response = await request(app).get("/priv/bug-reports");
    expect(response.body.page.total).toBeNull();
    expect(response.body.page.totalIsKnown).toBe(false);
  });
});

// ─── R5: search endpoints ───────────────────────────────────────────────────

describe("global search contract", () => {
  test("a short query returns nothing without consulting any source", async () => {
    const response = await request(app).get("/priv/search?q=a");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ records: [], operations: [] });
    expect(response.body.sourcesConsulted).toBeUndefined();
  });

  test("operations come from the permitted registry and carry a navigation target", async () => {
    const response = await request(app).get("/priv/search?q=readiness");
    expect(response.status).toBe(200);
    for (const operation of response.body.operations) {
      // A palette result NEVER executes. Every one is a place to go.
      expect(operation.to).toMatch(/^\/operations\/registry\?operation=/);
      expect(operation).toHaveProperty("copyable");
      // The server already dropped anything this viewer may not discover.
      expect(operation.availability?.state).not.toBe("unauthorized");
    }
  });

  test("a mod is offered no operation registry results at all", async () => {
    // `view_control_plane` is admin+. Discoverability is not executability, but
    // it is also not free: a tier that cannot inspect the registry is not told
    // what is in it.
    mocks.state.tier = "mod";
    const response = await request(app).get("/priv/search?q=readiness");
    expect(response.status).toBe(200);
    expect(response.body.operations).toEqual([]);
    expect(response.body.sourcesConsulted).not.toContain("registry");
  });

  test("the response names which sources were consulted", async () => {
    mocks.state.tier = "root";
    const response = await request(app).get("/priv/search?q=platform");
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.sourcesConsulted)).toBe(true);
    // So an empty result can say "nothing in the places we looked" rather than
    // an unqualified "no results" that might mean "we did not look".
    expect(response.body.sourcesConsulted.length).toBeGreaterThan(0);
  });
});

describe("run history contract", () => {
  test("an exact run lookup that finds nothing is a 404, not an empty list", async () => {
    // An empty list reads as "no runs match"; that is a different claim from
    // "that run does not exist".
    const response = await request(app).get("/priv/control-plane/runs/lookup/999999999");
    expect([404, 403]).toContain(response.status);
    if (response.status === 404) {
      expect(response.body.code).toBe("run_not_found");
    }
  });

  test("a malformed correlation id is refused rather than queried", async () => {
    const response = await request(app).get("/priv/control-plane/runs/correlation/" + encodeURIComponent("a,b"));
    expect([400, 403]).toContain(response.status);
    if (response.status === 400) {
      expect(response.body.code).toBe("correlation_id_invalid");
    }
  });
});

// ─── Platform growth ────────────────────────────────────────────────────────

describe("growth contract", () => {
  test("an admin may read it, and the answer is never cached", async () => {
    mocks.state.tier = "admin";
    const response = await request(app).get("/priv/platform/growth");
    expect(response.status).toBe(200);
    expect(response.body.summary.totalAccounts).toBe(40);
    expect(response.body.availability.liveTopic).toBe("growth");
    expect(response.headers["cache-control"]).toMatch(/no-store/);
  });

  test("a MOD may not — platform growth is not part of the queue", async () => {
    mocks.state.tier = "mod";
    const response = await request(app).get("/priv/platform/growth");
    expect(response.status).toBe(403);
    // …and nothing was computed before the refusal.
    expect(mocks.state.growthCalls).toEqual([]);
  });

  test("the range is forwarded as day keys, not raw input", async () => {
    await request(app).get("/priv/platform/growth?from=2026-08-01T12:00:00Z&to=2026-08-31");
    expect(mocks.state.growthCalls[0]).toEqual({ from: "2026-08-01", to: "2026-08-31" });
  });

  test("an unparseable date is dropped rather than becoming an epoch bound", async () => {
    await request(app).get("/priv/platform/growth?from=last%20tuesday");
    expect(mocks.state.growthCalls[0]).toEqual({ from: null, to: null });
  });

  test("the identifiable recent-signups read is a separate route with a second check", async () => {
    mocks.state.tier = "admin";
    const ok = await request(app).get("/priv/platform/growth/recent?limit=5");
    expect(ok.status).toBe(200);
    expect(ok.body.identifiable).toBe(true);
    expect(ok.body.recent[0].username).toBe("newest");
    expect(mocks.state.growthCalls[0]).toEqual({ recent: true, limit: 5 });
    expect(ok.headers["cache-control"]).toMatch(/no-store/);

    mocks.state.tier = "mod";
    mocks.state.growthCalls = [];
    const refused = await request(app).get("/priv/platform/growth/recent");
    expect(refused.status).toBe(403);
    expect(mocks.state.growthCalls).toEqual([]);
  });

  test("a missing migration surfaces with its own code, not as an empty chart", async () => {
    mocks.state.growthPayload = Object.assign(new Error("The growth function does not exist yet."), { status: 503, code: "growth_migration_missing" });
    const response = await request(app).get("/priv/platform/growth");
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("growth_migration_missing");
  });
});

// ─── Platform audience ──────────────────────────────────────────────────────

describe("audience contract", () => {
  test("an admin may read it", async () => {
    mocks.state.tier = "admin";
    const response = await request(app).get("/priv/platform/audience");
    expect(response.status).toBe(200);
    expect(response.body.range).toBeTruthy();
  });

  test("a MOD may not — growth and demographics are not part of the queue", async () => {
    mocks.state.tier = "mod";
    const response = await request(app).get("/priv/platform/audience");
    expect(response.status).toBe(403);
    // …and nothing was computed before the refusal.
    expect(mocks.state.audienceCalls).toEqual([]);
  });

  test("the range is forwarded as day keys, not raw input", async () => {
    await request(app).get("/priv/platform/audience?from=2026-08-01&to=2026-08-31");
    const call = mocks.state.audienceCalls.find((entry) => entry.kind === "range");
    expect(call.options).toMatchObject({ from: "2026-08-01", to: "2026-08-31" });
  });

  test("an unparseable date is dropped rather than becoming an epoch bound", async () => {
    // `new Date(null)` is 1970; a silently wrong window would return everything
    // and look like it worked.
    await request(app).get("/priv/platform/audience?from=last%20tuesday");
    expect(mocks.state.audienceCalls.find((entry) => entry.kind === "range").options.from).toBeNull();
  });

  test("the inactivity window is clamped to what the session store can vouch for", async () => {
    await request(app).get("/priv/platform/audience?inactiveAfterDays=365");
    const call = mocks.state.audienceCalls.find((entry) => entry.kind === "range");
    expect(call.options.inactiveAfterDays).toBe(30);

    mocks.state.audienceCalls = [];
    await request(app).get("/priv/platform/audience?inactiveAfterDays=1");
    expect(mocks.state.audienceCalls.find((entry) => entry.kind === "range").options.inactiveAfterDays).toBe(30);

    mocks.state.audienceCalls = [];
    await request(app).get("/priv/platform/audience?inactiveAfterDays=14");
    expect(mocks.state.audienceCalls.find((entry) => entry.kind === "range").options.inactiveAfterDays).toBe(14);
  });

  test("today's live figure is returned SEPARATELY from the recorded series", async () => {
    const response = await request(app).get("/priv/platform/audience");
    expect(response.body.live).toMatchObject({ day: "2026-09-07", partialDay: true });
    // A partial day must never be inside the series the chart draws as complete.
    expect(response.body.series).toEqual([]);
  });

  test("with no record table, nothing live is computed either", async () => {
    mocks.state.audienceRange = {
      ...mocks.state.audienceRange,
      availability: { ...mocks.state.audienceRange.availability, recordTableExists: false },
    };
    const response = await request(app).get("/priv/platform/audience");
    expect(response.body.live).toBeNull();
    expect(response.body.availability.recordTableExists).toBe(false);
  });

  test("the response carries its own availability rather than leaving it inferred", async () => {
    mocks.state.audienceRange = {
      ...mocks.state.audienceRange,
      availability: { ...mocks.state.audienceRange.availability, recordTableExists: true },
    };
    const response = await request(app).get("/priv/platform/audience");
    expect(response.body.availability).toMatchObject({ activityAvailable: false, sessionWindowDays: 30 });
    expect(response.body.coverage).toMatchObject({ missingDays: 30, activityAvailable: false });
  });
});
