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
  // Private review bytes for one object of a subject under open review. GET
  // only, extensionless (so the request classifier never mistakes it for a
  // static asset), and bounded: a subject type, its id and an object index.
  // A slot subject id carries `:<slot>` (`12:pfp`), so `:` (raw or %3A) is allowed.
  /^\/queue\/item\/[a-z_]{1,32}\/(?:[0-9A-Za-z_-]|:|%3[Aa]){1,96}\/media\/[0-9]{1,2}$/,
  // Held media (media admissions): the list, one admission, its decision and
  // the private review bytes of an object it names. Admission ids are UUIDs.
  /^\/held-media$/,
  /^\/held-media\/[0-9a-fA-F-]{36}(?:\/(?:decision|media\/[0-9]{1,2}))?$/,
  /^\/actions(?:\/.*)?$/,
  // `content_reports.id` is a UUID. Until MAIN-B5 only numeric ids matched, so
  // the portal's resolve/escalate on a real report never reached the router.
  /^\/reports(?:\/(?:transparency|(?:\d+|[0-9a-fA-F-]{36})(?:\/(?:resolve|escalate|decide|media))?))?$/,
  // Child-safety cases. The reference format is RORA-<uuid>, so the segment
  // pattern is tighter than a catch-all and a malformed one 404s at the mount.
  /^\/safety\/cases$/,
  /^\/safety\/cases\/RORA-[0-9a-f-]{36}$/,
  /^\/safety\/cases\/RORA-[0-9a-f-]{36}\/(?:assign|record-report|acknowledge|resolve|preserve)$/,
  /^\/safety\/operators$/,
  // Round 2.2.6 S-04: the owner's Cloudflare CSAM Scanning Tool notice (root, step-up).
  /^\/safety\/cloudflare-notices$/,
  /^\/audit$/,
  /^\/deletion-requests\/verifications(?:\/[0-9]{1,12})?$/,
  // PS-DEL-API-008: the root-only deletion review. Request ids are numeric.
  /^\/deletion-requests(?:\/[0-9]{1,12}\/(?:review|records|copy-review))?$/,
  // PS-AGE-API-031: the store's revoked-approval list (root only).
  /^\/age-signals\/revocations$/,
  // PS-SAFE-API-012: TAKE IT DOWN notices; references are TD- plus 10 characters.
  /^\/takedown-requests(?:\/TD-[A-HJ-NP-Z2-9]{10}(?:\/decision)?)?$/,
  // PS-SAFE-API-011: the held-text queue and one item's release or refusal (UUIDs).
  /^\/held-texts(?:\/[0-9a-fA-F-]{36}\/(?:release|refuse))?$/,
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
  // INTELLIGENCE CORE — economics reads, and the root-gated mutations.
  //
  // The reads shipped before this line existed, which made every one of them
  // unreachable from the portal: this allowlist is an explicit enumeration, and
  // a handler alone does not make a path reachable. Nothing surfaced it because
  // the read model was unit-tested directly and the browser test mocked the API.
  //
  // The four views are enumerated rather than written `[^/]+`, and the mutation
  // verbs are enumerated for the same reason the operation and containment verbs
  // are: a fifth one must require a deliberate edit here.
  /^\/control-plane\/intelligence\/(?:economics|reliability|routing|health|accounting-gaps)$/,
  /^\/intelligence\/routing\/[0-9]+\/(?:preview|activate)$/,
  /^\/intelligence\/routing\/rollback$/,
  /^\/intelligence\/pricing\/[0-9]+\/activate$/,
  /^\/intelligence\/revalue$/,

  // R5 — the global search behind the command palette. One path, GET only,
  // bounded server-side.
  /^\/search$/,

  // R5 — run history lookups. Enumerated rather than `[^/]+` for the same
  // reason the operation verbs are: a third lookup shape must require a
  // deliberate edit here.
  /^\/control-plane\/runs\/lookup\/[0-9]+$/,
  /^\/control-plane\/runs\/correlation\/[A-Za-z0-9._:@+-]+$/,

  // Audience — aggregate signup, activity, retention and age figures.
  // Read-only, admin and above; there is no matching mutation path.
  /^\/platform\/audience$/,

  // Growth — accounts in total and by day, live activity, the newest signups.
  // Read-only, admin and above; computed on read, so there is no job behind it.
  /^\/platform\/growth$/,
  /^\/platform\/growth\/recent$/,

  // 2.2.19z Uptime: what the data VPS checker recorded. Read-only, admin and above.
  /^\/platform\/uptime$/,

  // R6 — the privileged live stream and its health.
  //
  // It is in the allowlist for the same reason everything else is: a handler
  // alone does not make a path reachable through the portal mount, and the
  // recon named drift between the allowlist, the dev proxy and the router a
  // critical risk class. The dev proxy is computed from this list, so adding
  // the route here is what makes it work under `vite dev` too.
  /^\/stream$/,
  /^\/stream\/health$/,
];

export function isPrivPortalApiPath(pathname) {
  return PRIV_PORTAL_API_PATTERNS.some((pattern) => pattern.test(String(pathname || "")));
}
