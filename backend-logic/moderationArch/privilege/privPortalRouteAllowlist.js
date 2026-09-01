// PHASE 2 (§22) — EXPORTED so the Vite dev proxy can be DERIVED from it rather
// than maintaining a second regex.
//
// The recon named this exact drift class, and the dev proxy was already an
// instance of it: before Phase 2 it admitted neither `/ops/*`, `/platform/*`,
// `/system-settings/*`, `/mail/*` nor `/fulfillment/*`, all of which production
// serves. A duplicated catalog drifts; a derived one cannot.
export const PRIV_PORTAL_API_PATTERNS = [
  /^\/csrf$/,
  /^\/auth(?:\/.*)?$/,
  /^\/stats$/,
  /^\/queue\/(?:pending|flagged|assign|item\/[^/]+\/[^/]+)$/,
  /^\/actions(?:\/.*)?$/,
  /^\/reports(?:\/(?:transparency|\d+|(?:\d+\/(?:resolve|escalate)))?)?$/,
  /^\/audit$/,
  /^\/users\/(?:search|[^/]+\/(?:detail|restrict|ban|lift-ban|erase|purge-records|case-notes(?:\/[^/]+(?:\/pin)?)?))$/,
  /^\/accounts(?:\/(?:create|performance|[^/]+\/(?:suspend|revoke|reactivate|reset-credentials|ip-allowlist|sessions)))?$/,
  /^\/sessions\/[^/]+\/revoke$/,
  /^\/policy\/(?:active|versions|create|[^/]+\/activate)$/,
  /^\/emergency\/(?:state|writes-disabled|full-lockdown|deactivate|mass-revoke-sessions)$/,
  /^\/bug-reports(?:\/(?:[^/]+(?:\/(?:status|override-severity|assign|comment|resolve))?))?$/,
  /^\/feedback(?:\/(?:[^/]+(?:\/(?:respond|close|assign))?))?$/,
  /^\/appeals(?:\/(?:[^/]+(?:\/(?:uphold|overturn|escalate))?))?$/,
  /^\/system-settings\/[^/]+$/,
  /^\/mail\/(?:health|test-send)$/,
  /^\/fulfillment\/(?:reservations(?:\/(?:import|process|release-expired|confirmation-blast\/(?:preview|execute)|reopen-blast\/(?:preview|execute)|[^/]+\/reissue-claim-code))?|backer-codes(?:\/(?:generate|stats|inspect|cleanup-reservations|[^/]+\/revoke))?|backer-badge\/grant)$/,
  /^\/ops\/(?:reap-embed-jobs|cleanup-auth-onboarding)$/,
  /^\/platform\/readiness$/,
  /^\/support-services(?:\/[^/]+(?:\/policy)?)?$/,
  // PHASE 2 — Control-Plane Core. The registry reads, the operation dispatcher
  // and the run history. `operations/<id>` carries dots and dashes, so the
  // segment class is explicit rather than `[^/]+`, and the two verbs are
  // enumerated so no third one becomes reachable by adding a handler alone.
  /^\/control-plane\/(?:overview|systems|capabilities|operations|runs|contracts|health|observations|observer|anomalies|analyses|reports|recommendations)$/,
  /^\/control-plane\/systems\/[A-Za-z0-9._-]+$/,
  /^\/control-plane\/anomalies\/[0-9a-fA-F-]{36}$/,
  /^\/control-plane\/recommendations\/[0-9a-fA-F-]{36}\/review$/,
  /^\/control-plane\/operations\/[A-Za-z0-9._-]+\/(?:preview|execute)$/,
  // PHASE 4 — the operations surface, run reconciliation, the Verse inventory
  // and the drawbridge. `verse-support/read/<operationId>` is the ONE portal
  // path that can reach owner internals, and it does so only for an operator
  // holding a live owner grant.
  /^\/control-plane\/(?:coverage|verses|verse-support)$/,
  /^\/control-plane\/operations\/[A-Za-z0-9._-]+$/,
  /^\/control-plane\/runs\/[0-9]+$/,
  /^\/control-plane\/runs\/[0-9]+\/reconcile$/,
  /^\/control-plane\/verses\/[0-9]+$/,
  /^\/control-plane\/verses\/[0-9]+\/support$/,
  /^\/control-plane\/verse-support\/requests$/,
  /^\/control-plane\/verse-support\/read\/[A-Za-z0-9._-]+$/,
  // PHASE 5 — incidents, automation policy and Verse platform containment.
  //
  // The three containment verbs are enumerated rather than written `[^/]+`, for
  // the same reason the operation verbs are: a fourth containment action must
  // require a deliberate edit here, not merely a handler somebody added.
  /^\/control-plane\/(?:incidents|automation)$/,
  /^\/control-plane\/incidents\/[0-9a-fA-F-]{36}$/,
  /^\/control-plane\/automation\/(?:policies|decisions|resume|pause)$/,
  /^\/control-plane\/automation\/policies\/[0-9]+$/,
  /^\/control-plane\/automation\/policies\/[0-9]+\/(?:arm|halt|simulate)$/,
  /^\/control-plane\/verses\/[0-9]+\/containment$/,
  /^\/control-plane\/verses\/[0-9]+\/containment\/(?:restrict|quarantine|release)$/,
];

export function isPrivPortalApiPath(pathname) {
  return PRIV_PORTAL_API_PATTERNS.some((pattern) => pattern.test(String(pathname || "")));
}
