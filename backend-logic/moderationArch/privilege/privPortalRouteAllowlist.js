const PRIV_PORTAL_API_PATTERNS = [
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
];

export function isPrivPortalApiPath(pathname) {
  return PRIV_PORTAL_API_PATTERNS.some((pattern) => pattern.test(String(pathname || "")));
}
