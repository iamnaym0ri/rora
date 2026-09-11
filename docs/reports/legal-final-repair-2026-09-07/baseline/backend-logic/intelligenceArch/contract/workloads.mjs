// Intelligence Core — the workload / call-role vocabulary.
//
// This is the routing, accounting and Admin-grouping key for every provider
// call Rora makes. It is frozen on purpose: a routing policy that can name an
// arbitrary string is a policy nobody can validate, and an economics query that
// groups by a free-text column is a query that silently splits one workload
// into two the first time a caller mistypes it.
//
// Two facts from the recon shaped this vocabulary.
//
//   1. `callKind` was insufficient. The old seam had four kinds, and the
//      OVERRIDES call borrowed STRUCTURE's — so the two most retried calls in
//      the planner were indistinguishable in any record that survived the
//      request. Override is its own role here.
//
//   2. Attempts were implicit. The planner labelled a retry by writing
//      "structure.retry" into an in-memory string. A retry is not a different
//      ROLE; it is the same role attempted again. Role and attempt are separate
//      fields, so routing stays keyed to a small stable set while accounting
//      can still say which physical attempt cost what.

export const WORKLOAD = Object.freeze({
  TRANSLATION: "translation",
  AESTHETIC_NAMING: "aesthetic_naming",
  OBSERVABILITY: "observability",
});

export const CALL_ROLE = Object.freeze({
  // translation — the Self-Verse planner's four calls.
  RECIPE: "recipe",
  STRUCTURE: "structure",
  FRAMING: "framing",
  OVERRIDES: "overrides",
  // aesthetic_naming — one call per discovered cluster.
  NAME: "name",
  // observability — the Observer's logical tiers. They are CALL ROLES here,
  // not providers: Observer keeps the tier semantics that decide how much
  // deliberation an anomaly deserves, and loses the ability to name a vendor.
  FAST: "fast",
  REASONING: "reasoning",
  CRITICAL: "critical",
});

// Which roles are legal for which workload. Validation is not decoration: a
// route resolved for `translation.fast` would find no rule, fall through to a
// default, and spend money under a coordinate no report would ever group.
const ROLES_BY_WORKLOAD = Object.freeze({
  [WORKLOAD.TRANSLATION]: Object.freeze([
    CALL_ROLE.RECIPE, CALL_ROLE.STRUCTURE, CALL_ROLE.FRAMING, CALL_ROLE.OVERRIDES,
  ]),
  [WORKLOAD.AESTHETIC_NAMING]: Object.freeze([CALL_ROLE.NAME]),
  [WORKLOAD.OBSERVABILITY]: Object.freeze([
    CALL_ROLE.FAST, CALL_ROLE.REASONING, CALL_ROLE.CRITICAL,
  ]),
});

export function workloadIds() {
  return Object.values(WORKLOAD);
}

export function rolesFor(workload) {
  return ROLES_BY_WORKLOAD[workload] || null;
}

export function isValidWorkloadRole(workload, callRole) {
  const roles = ROLES_BY_WORKLOAD[workload];
  return Array.isArray(roles) && roles.includes(callRole);
}

/** The canonical `workload.callRole` string used as a policy and report key. */
export function routeKey(workload, callRole) {
  return `${workload}.${callRole}`;
}

/** Every legal route key, for policy validation and Admin grouping. */
export function allRouteKeys() {
  const out = [];
  for (const workload of workloadIds()) {
    for (const role of ROLES_BY_WORKLOAD[workload]) out.push(routeKey(workload, role));
  }
  return Object.freeze(out);
}
