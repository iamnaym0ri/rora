/**
 * A2a verification harness — the logic, separated from the CLI so it can be
 * unit-tested against mocks (Track A / A2c, P0).
 *
 * WHAT THIS IS FOR. The A2a outreach path has never run against real model
 * providers or the production database. This drives the REAL HTTP API as the
 * operator: it builds one draft per recipe, asserts each is absent from every
 * surface that lists Verses, and discards them again.
 *
 * WHAT PROTECTS PRODUCTION.
 * - Every draft this run creates is recorded in a run file under its own run
 *   id. `cleanup` and every other write refuse any draft id that is not in
 *   that file, so the harness can never touch a draft a human made.
 * - `--dry-run` performs no request that writes.
 * - An assertion that could not be evaluated is reported as a FAILURE, never
 *   as a pass. A surface that needs an optional second session and has none is
 *   reported as SKIPPED, and skipped is never counted as verified.
 *
 * The run file holds live preview links (they contain the raw token). It is
 * written with owner-only permissions and deleted by `--cleanup`.
 */

export const RUN_STATE_VERSION = 1;

/** The three drafts a run builds: one per live recipe. */
export const DRAFT_BLUEPRINTS = Object.freeze([
  Object.freeze({
    recipeKey: "editorial_journal.reader",
    label: "Reader",
    description:
      "A writing circle that publishes long essays grouped by season, keeps a reading list of "
      + "references, and lets a curator introduce each edition.",
  }),
  Object.freeze({
    recipeKey: "gallery_showcase.showcase_wall",
    label: "Showcase",
    description:
      "A photography collective that walks one stretch of coast every week, shows a few frames "
      + "from each walk on a shared wall, and groups them into series by season.",
  }),
  Object.freeze({
    recipeKey: "chat_community.channel_hub",
    label: "Channel Hub",
    description:
      "A hobby group moving out of one crowded group chat into named rooms, with a quiet room "
      + "for questions, one for finished work, and one for planning meets.",
  }),
]);

const RUN_ID_PATTERN = /^ovd-\d{8}-\d{6}-[a-z0-9]{4}$/;

export function newRunId(now = new Date(), suffix) {
  const pad = (n, width = 2) => String(n).padStart(width, "0");
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}`
    + `-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
  const tail = String(suffix || Math.random().toString(36).slice(2, 6)).toLowerCase().padEnd(4, "0").slice(0, 4);
  return `ovd-${stamp}-${tail}`;
}

export function isRunId(value) {
  return typeof value === "string" && RUN_ID_PATTERN.test(value);
}

/** The community name a verification draft carries. Recognisable, and it says what it is. */
export function verificationCommunityName(blueprint, runId) {
  const tail = String(runId).slice(-4);
  return `A2a check ${blueprint.label} ${tail}`;
}

export function newRunState(runId, now = new Date()) {
  if (!isRunId(runId)) throw new Error(`refusing a malformed run id: ${runId}`);
  return { version: RUN_STATE_VERSION, runId, createdAt: now.toISOString(), drafts: [] };
}

export function readRunState(raw) {
  const state = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!state || state.version !== RUN_STATE_VERSION) throw new Error("unreadable run file: wrong version");
  if (!isRunId(state.runId)) throw new Error("unreadable run file: no run id");
  if (!Array.isArray(state.drafts)) throw new Error("unreadable run file: no drafts");
  return state;
}

/**
 * The one gate that keeps this harness off rows it did not create. Every write
 * asks it first, and it answers on the run file alone — never on a response
 * body, which the server controls.
 */
export function runOwnsDraft(state, draftId) {
  const id = Number(draftId);
  if (!Number.isInteger(id) || id <= 0) return false;
  return (state?.drafts || []).some((draft) => Number(draft.draftId) === id);
}

export function recordedDraft(state, draftId) {
  return (state?.drafts || []).find((draft) => Number(draft.draftId) === Number(draftId)) || null;
}

/** Reads the draft a build response describes; returns null if it is not usable. */
export function draftFromBuildResponse(body, blueprint) {
  const draft = body?.draft;
  const draftId = Number(draft?.id);
  if (!draft || !Number.isInteger(draftId) || draftId <= 0) return null;
  if (typeof draft.previewPath !== "string" || !draft.previewPath.startsWith("/p/")) return null;
  const verseId = Number(body?.verseId);
  return {
    draftId,
    recipeKey: blueprint.recipeKey,
    recipeLabel: draft.recipeLabel || blueprint.label,
    communityName: draft.communityName || null,
    verseId: Number.isInteger(verseId) && verseId > 0 ? verseId : null,
    verseSlug: typeof body?.slug === "string" ? body.slug : null,
    previewPath: draft.previewPath,
    expiresAt: draft.expiresAt || null,
    status: draft.status || "active",
  };
}

/** True when a listed row is one of this run's drafts, by id or by slug. */
export function rowMatchesDraft(row, draft) {
  if (!row || !draft) return false;
  const rowId = Number(row.verseId ?? row.verse_id ?? row.id);
  if (Number.isInteger(rowId) && rowId > 0 && draft.verseId && rowId === Number(draft.verseId)) return true;
  const rowSlug = row.slug ?? row.verse_slug ?? row.verseSlug ?? row.verseName ?? row.name;
  return Boolean(draft.verseSlug) && typeof rowSlug === "string" && rowSlug === draft.verseSlug;
}

/**
 * Pulls every plausible Verse row out of a response body, whatever shape it
 * has. Deliberately greedy: a surface that hides a draft inside a nested list
 * this misses would be reported as a pass it did not earn, so this walks the
 * whole body and collects every object carrying a verse id or a slug.
 */
export function collectVerseRows(body, limit = 5000) {
  const rows = [];
  const seen = new Set();
  const walk = (node, depth) => {
    if (!node || depth > 12 || rows.length >= limit) return;
    if (Array.isArray(node)) { for (const item of node) walk(item, depth + 1); return; }
    if (typeof node !== "object") return;
    if (seen.has(node)) return;
    seen.add(node);
    const hasId = node.verseId != null || node.verse_id != null;
    const hasSlug = typeof node.slug === "string" || typeof node.verse_slug === "string"
      || typeof node.verseSlug === "string" || typeof node.verseName === "string";
    if (hasId || hasSlug) rows.push(node);
    for (const value of Object.values(node)) walk(value, depth + 1);
  };
  walk(body, 0);
  return rows;
}

/** The route a draft is built through, and the operator routes that manage one. */
export const BUILD_PATH = "/verses/generate";
export const discardPath = (draftId) => `/verses/outreach-drafts/${encodeURIComponent(draftId)}/discard`;

/**
 * The API path the preview page fetches. `previewPath` ("/p/<token>") is the
 * FRONTEND route on the web host; asking the API host for it would 404 for the
 * wrong reason and read as a pass. The token is the same one.
 */
export function apiPreviewPath(draft) {
  const token = String(draft?.previewPath || "").replace(/^\/p\//, "");
  return `/verses/draft-preview/${token}`;
}

export const RESULT = Object.freeze({ PASS: "pass", FAIL: "fail", SKIP: "skip" });

export function summarise(results) {
  return {
    pass: results.filter((r) => r.result === RESULT.PASS).length,
    fail: results.filter((r) => r.result === RESULT.FAIL).length,
    skip: results.filter((r) => r.result === RESULT.SKIP).length,
    failed: results.filter((r) => r.result === RESULT.FAIL).map((r) => r.label),
  };
}

/**
 * Absence assertion. A surface PASSES only when it answered 2xx and showed no
 * draft. A surface that could not be read is a FAILURE: an unread surface has
 * verified nothing, and reporting it as a pass is exactly the lie this harness
 * exists to prevent.
 */
function absence({ response, drafts }) {
  if (response.status < 200 || response.status >= 300) {
    return { result: RESULT.FAIL, detail: `HTTP ${response.status} — surface unreadable, nothing verified` };
  }
  const rows = collectVerseRows(response.json);
  const leaked = drafts.filter((draft) => rows.some((row) => rowMatchesDraft(row, draft)));
  if (leaked.length) {
    return {
      result: RESULT.FAIL,
      detail: `LEAKED ${leaked.map((d) => `${d.recipeLabel} (verse ${d.verseId})`).join(", ")}`,
    };
  }
  return { result: RESULT.PASS, detail: `${rows.length} row(s) listed, none of them drafts` };
}

/**
 * Every surface that shows Verses to somebody. `path` receives the run context
 * ({ drafts, draft, operatorUserId, visitorUserId }).
 *
 * `as: "visitor"` needs the optional second account; without it those rows are
 * SKIPPED. `as: "anon"` is signed out.
 */
export const SURFACES = Object.freeze([
  {
    key: "discovery", label: "discovery", as: "operator", method: "GET",
    path: () => "/verses/discover", assert: absence,
  },
  {
    key: "recommendations", label: "recommendations (and its cached snapshot)", as: "operator", method: "GET",
    path: () => "/rora/main/verses/recommendations", assert: absence, repeat: true,
  },
  {
    // The real search over user Verses. `/rora/main/verses/search` scores the
    // predefined directory only and carries no verse id or slug, so it could
    // never find a generated Verse; it is checked below for completeness.
    key: "search", label: "search by community name", as: "operator", method: "GET",
    path: ({ draft }) => `/verses/discover?q=${encodeURIComponent(String(draft?.communityName || "A2a check").slice(0, 24))}`,
    assert: absence,
  },
  {
    key: "search-slug", label: "search by draft address", as: "operator", method: "GET",
    path: ({ draft }) => `/verses/discover?q=${encodeURIComponent(draft?.verseSlug || "d-")}`,
    assert: absence,
  },
  {
    key: "search-hub", label: "hub search (predefined directory)", as: "operator", method: "GET",
    path: ({ draft }) => `/rora/main/verses/search?q=${encodeURIComponent(String(draft?.communityName || "A2a check").slice(0, 24))}`,
    assert: absence,
  },
  {
    key: "directory", label: "snapshot directory", as: "operator", method: "GET",
    path: () => "/rora/main/verses/directory", assert: absence,
  },
  {
    key: "overview", label: "overview (joined, recommendations, seats)", as: "operator", method: "GET",
    path: () => "/rora/main/overview", assert: absence,
  },
  {
    key: "joined-list-light", label: "lightweight joined list", as: "operator", method: "GET",
    path: () => "/rora/main/verses/joined-list", assert: absence,
  },
  {
    key: "joined-feed", label: "joined-member feed", as: "operator", method: "GET",
    path: () => "/rora/main/feed/joined-verses", assert: absence,
  },
  {
    key: "hub-joined", label: "Verse hub (joined, recommended, directory)", as: "operator", method: "GET",
    path: () => "/rora/main/verses/hub", assert: absence,
  },
  {
    key: "hub-joined-list", label: "joined list", as: "operator", method: "GET",
    path: () => "/rora/main/verses/joined", assert: absence,
  },
  {
    key: "hub-mine", label: "My Verses", as: "operator", method: "GET",
    path: () => "/verses/mine", assert: absence,
  },
  {
    key: "hub-subaccounts", label: "subaccount panel seats", as: "operator", method: "GET",
    path: () => "/rora/main/verses/subaccounts", assert: absence,
  },
  {
    key: "profile-verses", label: "the operator's profile, seen by someone else", as: "visitor", method: "GET",
    path: ({ operatorUserId }) => `/rora/main/profile/${operatorUserId}`, assert: absence,
  },
  {
    key: "profile-public", label: "the operator's public profile, signed out", as: "anon", method: "GET",
    path: ({ operatorUserId }) => `/rora/main/profile/public/${operatorUserId}`, assert: absence,
  },
  {
    key: "profile-activity", label: "profile Verse activity", as: "visitor", method: "GET",
    path: ({ operatorUserId }) => `/rora/main/profile/${operatorUserId}/activity`, assert: absence,
  },
  {
    key: "friend-activity", label: "Friends Corner", as: "visitor", method: "GET",
    path: () => "/rora/main/friends-corner", assert: absence,
  },
  {
    key: "friend-verses", label: "a friend's Verses", as: "visitor", method: "GET",
    path: ({ operatorUserId }) => `/rora/main/friends-corner/${operatorUserId}/verses`, assert: absence,
  },
  {
    // The one probe that attempts a write. A2a must refuse it; if it ever
    // succeeds, that IS the finding, and the run says so loudly.
    key: "referral", label: "referral creation is refused for a draft", as: "operator", method: "POST",
    path: ({ draft }) => `/verses/${draft?.verseId}/referrals`,
    body: () => ({}),
    assert: ({ response }) => {
      if (response.status === 403 || response.status === 404) {
        return { result: RESULT.PASS, detail: `HTTP ${response.status}${response.json?.code ? ` ${response.json.code}` : ""}` };
      }
      if (response.status >= 200 && response.status < 300) {
        return { result: RESULT.FAIL, detail: "a referral was CREATED for a draft — remove it by hand" };
      }
      return { result: RESULT.FAIL, detail: `HTTP ${response.status} — expected 403/404, nothing verified` };
    },
  },
]);

/**
 * The verifier. `http` is an object of callers keyed by identity
 * (`operator`, `visitor`, `anon`), each `(method, path, body?) => { status, json }`.
 * A missing identity means that identity was not configured; surfaces that
 * need it are SKIPPED, never passed.
 */
export function makeVerifier({
  http, state, surfaces = SURFACES, context = {}, log = () => {}, dryRun = false, now = () => new Date(),
}) {
  const call = async (as, method, path, body) => {
    const caller = http[as];
    if (!caller) return { missingIdentity: true, status: 0, json: null };
    return caller(method, path, body);
  };

  async function build() {
    const results = [];
    for (const blueprint of DRAFT_BLUEPRINTS) {
      const name = verificationCommunityName(blueprint, state.runId);
      const label = `build ${blueprint.label}`;
      if (dryRun) {
        results.push({ label, result: RESULT.SKIP, detail: `dry run — would POST ${BUILD_PATH} as "${name}"` });
        continue;
      }
      const response = await call("operator", "POST", BUILD_PATH, {
        mode: "outreach_draft",
        name,
        recipeHint: blueprint.recipeKey,
        description: blueprint.description,
      });
      const draft = response.status >= 200 && response.status < 300
        ? draftFromBuildResponse(response.json, blueprint)
        : null;
      if (!draft) {
        results.push({
          label,
          result: RESULT.FAIL,
          detail: `HTTP ${response.status}${response.json?.code ? ` ${response.json.code}` : ""}`,
        });
        continue;
      }
      state.drafts.push({ ...draft, builtAt: now().toISOString() });
      results.push({
        label,
        result: RESULT.PASS,
        detail: `draft ${draft.draftId} · /verse/${draft.verseSlug} · expires ${draft.expiresAt}`,
        draft,
      });
      // The point of the whole exercise: the link works, signed out, and
      // serves THIS draft in THIS recipe.
      const preview = await call("anon", "GET", apiPreviewPath(draft));
      const payload = preview.json;
      const servesThisDraft = preview.status === 200
        && payload?.draft?.recipeKey === blueprint.recipeKey
        && payload?.draft?.communityName === name
        && Boolean(payload?.presentation?.layoutKey);
      results.push({
        label: `${blueprint.label} preview opens signed out`,
        result: servesThisDraft ? RESULT.PASS : RESULT.FAIL,
        detail: servesThisDraft
          ? `HTTP 200 · layout ${payload.presentation.layoutKey}`
          : `HTTP ${preview.status}${payload?.code ? ` ${payload.code}` : ""} — the link did not serve this draft`,
      });
    }
    return results;
  }

  /** What a dry run describes when no draft exists yet. */
  const SAMPLE_DRAFT = Object.freeze({
    draftId: 0, recipeLabel: "(example)", communityName: "A2a check Reader 0000",
    verseId: 0, verseSlug: "d-xxxxxxxx", previewPath: "/p/<token>",
  });

  async function check() {
    const results = [];
    const drafts = state.drafts.length ? state.drafts : (dryRun ? [SAMPLE_DRAFT] : []);
    if (!drafts.length) {
      return [{ label: "check", result: RESULT.FAIL, detail: "this run built no drafts — nothing to verify" }];
    }
    for (const surface of surfaces) {
      for (const pass of surface.repeat ? [1, 2] : [1]) {
        const label = surface.repeat ? `${surface.label} (read ${pass})` : surface.label;
        if (dryRun) {
          results.push({ label, result: RESULT.SKIP, detail: `dry run — would ${surface.method} ${surface.path({ ...context, drafts, draft: drafts[0] })}` });
          continue;
        }
        const scope = { ...context, drafts, draft: drafts[0] };
        const path = surface.path(scope);
        const response = await call(surface.as, surface.method, path, surface.body?.(scope));
        if (response.missingIdentity) {
          results.push({ label, result: RESULT.SKIP, detail: `no ${surface.as} session configured — not verified` });
          continue;
        }
        results.push({ label, ...surface.assert({ response, drafts, path }) });
      }
    }
    return results;
  }

  async function cleanup() {
    const results = [];
    if (!state.drafts.length) {
      return [{ label: "cleanup", result: RESULT.SKIP, detail: "this run has no drafts recorded — nothing to discard" }];
    }
    for (const draft of [...state.drafts]) {
      const label = `discard ${draft.recipeLabel} (draft ${draft.draftId})`;
      if (!runOwnsDraft(state, draft.draftId)) {
        results.push({ label, result: RESULT.FAIL, detail: "refused: not created by this run" });
        continue;
      }
      if (dryRun) {
        results.push({ label, result: RESULT.SKIP, detail: `dry run — would POST ${discardPath(draft.draftId)}` });
        continue;
      }
      const discard = await call("operator", "POST", discardPath(draft.draftId), {});
      const discarded = discard.status >= 200 && discard.status < 300
        && (discard.json?.draft?.status === "discarded" || discard.json?.changed === true);
      results.push({
        label,
        result: discarded ? RESULT.PASS : RESULT.FAIL,
        detail: `HTTP ${discard.status}${discard.json?.code ? ` ${discard.json.code}` : ""}`,
      });
      const preview = await call("anon", "GET", apiPreviewPath(draft));
      if (preview.missingIdentity) {
        results.push({ label: `${draft.recipeLabel} link dies`, result: RESULT.SKIP, detail: "no anonymous caller configured" });
        continue;
      }
      results.push({
        label: `${draft.recipeLabel} preview link returns 404 after discard`,
        result: preview.status === 404 ? RESULT.PASS : RESULT.FAIL,
        detail: `HTTP ${preview.status}`,
      });
    }
    return results;
  }

  return { build, check, cleanup };
}
