// RORA INTERNAL SERVICE — CONNECTOR ACTIVITY BRIDGE CONTRACT
// ============================================================================
// The Realtime Gateway emits from inside the backend, after a durable write.
// Exactly one product flow cannot do that: connector activity is written by
// `scripts/pollSpotifyActivity.js`, a Railway cron process that talks to the
// data plane directly and never enters the backend at all.
//
// This is the bridge, and it is deliberately the SMALLEST possible one:
//
//     poller ──[bearer]──► POST /internal/connectors/activity-changed
//                                   { userId, connectorType }
//                                          │
//                                          ▼
//                          verify the caller · verify the shape ·
//                          verify the target actually owns that connector
//                                          │
//                                          ▼
//                            emitProfileActivityChanged(userId)
//
// WHAT THE POLLER CANNOT DO, BY CONSTRUCTION AND NOT BY VALIDATION:
//
//   · name a topic — there is no topic field;
//   · name an event — there is no event field;
//   · send a payload — the doorbell is content-free, so there is nothing to
//     carry a provider's track data into a browser;
//   · reach the Realtime hub, the Redis bus, or any other flow's topic;
//   · address a user who does not hold the connector it claims to have polled.
//
// The residual authority of a leaked poller credential is therefore: "cause
// browsers belonging to real connector owners to refetch their own activity
// from an endpoint that already applies the full privacy filter". That is extra
// HTTP load, bounded by a rate limit — not a disclosure.
//
// AUTHENTICATION REUSES THE EXISTING NON-HUMAN IDENTITY PATTERN rather than
// inventing a second framework: the same frozen identity descriptor, the same
// three fail-closed refusals, and the same credential-collision rule as
// `observerContract.js` and `automationContract.js`.
//
// It does NOT reuse their identities. The observer and the automation runner are
// control-plane actors with capability machinery attached; handing a product
// data poller either one would grant it authority over operations it has no
// business near. A third, narrower identity is the least-privilege answer.

/** The connector poller's stable internal identity. One id, in code, not a row. */
export const CONNECTOR_BRIDGE_IDENTITY = Object.freeze({
  actorId: "rora.connector.poller",
  displayName: "Connector activity poller",
  credentialEnvVar: "RORA_CONNECTOR_BRIDGE_TOKEN",
  // Named so the collision refusal below can be explicit about what it refuses.
  peerCredentialEnvVars: Object.freeze(["RORA_OBSERVER_TOKEN", "RORA_AUTOMATION_TOKEN"]),
});

/** The one thing this identity may cause. Not a verb list — a single action. */
export const CONNECTOR_BRIDGE_ACTION = "connector.activity.changed";

/**
 * Connector types this bridge will accept.
 *
 * A closed list, so a compromised or buggy caller cannot invent a connector
 * class and have it flow through into product state. Spotify is the only live
 * poller; adding one is a deliberate edit here.
 */
export const CONNECTOR_BRIDGE_TYPES = Object.freeze(["spotify"]);

export class ConnectorBridgeError extends Error {
  constructor(code, message, status = 403) {
    super(message);
    this.name = "ConnectorBridgeError";
    this.code = code;
    this.status = status;
  }
}

/**
 * Authenticate the connector poller from a presented secret.
 *
 * Three refusals, matching the established pattern:
 *
 *   1. unconfigured deployment → refuse. A missing secret never means
 *      "no auth required", which is the failure mode that turns an internal
 *      route into a public one the moment it is deployed without its env.
 *   2. THE BRIDGE SECRET EQUALS THE OBSERVER'S OR AUTOMATION'S → refuse.
 *      Comparing the presented token against theirs would only catch somebody
 *      sending the wrong one; setting two env vars to one value would silently
 *      defeat it. So the equality itself is the error and the deployment is
 *      treated as misconfigured.
 *   3. wrong secret → refuse, with the same message as a missing one.
 */
export function authenticateConnectorBridge(presentedToken, { env = process.env } = {}) {
  const expected = env?.[CONNECTOR_BRIDGE_IDENTITY.credentialEnvVar];

  if (!expected || typeof expected !== "string" || !expected.trim()) {
    throw new ConnectorBridgeError(
      "connector_bridge_not_configured",
      "No connector bridge credential is configured on this deployment.",
      503,
    );
  }
  for (const peerVar of CONNECTOR_BRIDGE_IDENTITY.peerCredentialEnvVars) {
    const peer = env?.[peerVar];
    if (peer && String(peer) === String(expected)) {
      throw new ConnectorBridgeError(
        "connector_bridge_credential_collides",
        "The connector bridge credential is identical to another internal credential. One credential may not hold two authorities.",
        503,
      );
    }
  }
  if (!presentedToken || String(presentedToken) !== String(expected)) {
    throw new ConnectorBridgeError("connector_bridge_credential_invalid", "Connector bridge credential rejected.");
  }
  return Object.freeze({ actorId: CONNECTOR_BRIDGE_IDENTITY.actorId, action: CONNECTOR_BRIDGE_ACTION });
}

/**
 * Validate the one request shape this bridge accepts.
 *
 * Note what is NOT parsed here, because it is not accepted at all: a topic, an
 * event name, a payload, a timestamp, a summary, or anything a provider
 * returned. The request says *that* a known user's connector activity changed,
 * never *what* it changed to.
 */
export function parseConnectorActivityEvent(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ConnectorBridgeError("connector_bridge_body_invalid", "A connector activity event object is required.", 400);
  }

  const extraKeys = Object.keys(body).filter((key) => key !== "userId" && key !== "connectorType");
  if (extraKeys.length) {
    // Refused rather than ignored: silently dropping unknown keys is how a
    // caller comes to believe it can pass a payload, and how the next person
    // adds one.
    throw new ConnectorBridgeError(
      "connector_bridge_body_unexpected_keys",
      `Unexpected field(s): ${extraKeys.slice(0, 5).join(", ")}. This endpoint accepts userId and connectorType only.`,
      400,
    );
  }

  const userId = Number(body.userId);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new ConnectorBridgeError("connector_bridge_user_invalid", "A positive integer userId is required.", 400);
  }

  const connectorType = String(body.connectorType || "").trim().toLowerCase();
  if (!CONNECTOR_BRIDGE_TYPES.includes(connectorType)) {
    throw new ConnectorBridgeError("connector_bridge_type_invalid", "Unknown connector type.", 400);
  }

  return { userId, connectorType };
}
