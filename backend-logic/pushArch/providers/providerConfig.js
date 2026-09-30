/**
 * Provider credentials and the namespace they are allowed to speak for.
 *
 * ─── NOTHING HERE THROWS AT IMPORT ─────────────────────────────────────────
 *
 * A missing APNs key must make push honestly unavailable, not take the API
 * down. Every loader returns `{ ready, reason }` so the settings screen can
 * say "not configured yet", the worker can refuse to claim work, and the
 * operator gets one clear reason instead of a crash loop.
 *
 * ─── THE CLIENT NEVER CHOOSES A CREDENTIAL ─────────────────────────────────
 *
 * A registration arrives from a device saying "I am an Android installation of
 * com.example.app". That string is stored on the row, but it is never used to
 * pick a credential. The sender compares the row's namespace against the ONE
 * namespace this server is configured for and refuses the send when they
 * differ. Without that, a client could register a namespace and steer Rora's
 * credentials at an app it does not own.
 *
 * ─── DEVELOPMENT AND PRODUCTION ARE DIFFERENT UNIVERSES ────────────────────
 *
 * An APNs sandbox token is meaningless to the production host and answers
 * `BadDeviceToken` there. The environment is therefore part of the
 * installation's identity, part of the unique index, and checked before every
 * send rather than inferred from NODE_ENV.
 *
 * Credentials live in restricted files outside Git, exactly as the B2 trial
 * established. Nothing here logs a key, a token or a file's contents.
 */
import { readFileSync } from "node:fs";
import { logger } from "../../shared/logger.js";

export const PUSH_ENVIRONMENTS = Object.freeze(["development", "production"]);

function readJsonFile(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function flagOn(value) {
  const normalized = String(value ?? "").trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "on";
}

/**
 * Is the push system switched on at all?
 *
 * Default OFF. Phase 5 builds the software; turning it on is an activation
 * step with provider consoles behind it, and a flag that defaults to on would
 * make every deploy of this branch start trying to reach Apple.
 */
export function pushEnabled(env = process.env) {
  return flagOn(env.RORA_PUSH_ENABLED);
}

export function pushEnvironment(env = process.env) {
  const value = String(env.RORA_PUSH_ENVIRONMENT ?? "development").trim().toLowerCase();
  return PUSH_ENVIRONMENTS.includes(value) ? value : "development";
}

/**
 * APNs: `{ teamId, keyId, topic, privateKeyFile }` in a restricted JSON file.
 * The topic is the iOS bundle identifier, and it doubles as the app namespace
 * an iOS installation must match.
 */
export function apnsConfig(env = process.env) {
  // As with FCM, the configuration may be supplied inline (Railway) or as a
  // restricted file; inline wins. Inline, the .p8 contents travel in the same
  // JSON as `privateKey`; a `privateKeyFile` path still works in either form.
  const inline = String(env.RORA_PUSH_APNS_CONFIG_JSON || "").trim();
  const path = env.RORA_PUSH_APNS_CONFIG_FILE;
  if (!inline && !path) return { ready: false, reason: "apns_config_file_unset" };
  try {
    const config = inline ? JSON.parse(inline) : readJsonFile(path);
    if (!/^[A-Z0-9]{10}$/.test(String(config.teamId || ""))) return { ready: false, reason: "apns_team_id_invalid" };
    if (!/^[A-Z0-9]{10}$/.test(String(config.keyId || ""))) return { ready: false, reason: "apns_key_id_invalid" };
    if (!/^[a-zA-Z0-9.-]{3,200}$/.test(String(config.topic || ""))) return { ready: false, reason: "apns_topic_invalid" };
    if (!config.privateKey && !config.privateKeyFile) return { ready: false, reason: "apns_private_key_unset" };

    const privateKey = config.privateKey ? String(config.privateKey) : readFileSync(config.privateKeyFile, "utf8");
    if (!privateKey.includes("BEGIN PRIVATE KEY")) return { ready: false, reason: "apns_private_key_unreadable" };

    return {
      ready: true,
      reason: null,
      teamId: config.teamId,
      keyId: config.keyId,
      topic: config.topic,
      privateKey,
      appNamespace: config.topic,
    };
  } catch (error) {
    // The path and the message could both name a filesystem location; log the
    // class of failure, never the value.
    logger.warn({ context: "push.apnsConfig", code: error?.code }, "APNs configuration could not be read");
    return { ready: false, reason: "apns_config_unreadable" };
  }
}

/**
 * FCM: a Google service-account JSON, server-side only. `RORA_PUSH_ANDROID_PACKAGE`
 * carries the Android application id separately, because a service account is
 * scoped to a Firebase project and a project can host several apps.
 */
export function fcmConfig(env = process.env) {
  // The service-account JSON may be supplied inline, which is how Railway
  // holds every other backend secret, or as a restricted file. Inline wins
  // when both are set. Either way it is parsed here and never logged: a
  // SyntaxError message can quote the input, so only the code is recorded.
  const inline = String(env.RORA_PUSH_FCM_SERVICE_ACCOUNT_JSON || "").trim();
  const path = env.RORA_PUSH_FCM_SERVICE_ACCOUNT_FILE;
  if (!inline && !path) return { ready: false, reason: "fcm_service_account_file_unset" };
  const appNamespace = String(env.RORA_PUSH_ANDROID_PACKAGE || "").trim();
  if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(appNamespace)) {
    return { ready: false, reason: "fcm_android_package_invalid" };
  }
  try {
    const account = inline ? JSON.parse(inline) : readJsonFile(path);
    if (!/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(String(account.project_id || ""))) {
      return { ready: false, reason: "fcm_project_invalid" };
    }
    if (!account.client_email || !account.private_key) return { ready: false, reason: "fcm_credentials_incomplete" };

    return {
      ready: true,
      reason: null,
      projectId: account.project_id,
      clientEmail: account.client_email,
      privateKey: account.private_key,
      appNamespace,
    };
  } catch (error) {
    logger.warn({ context: "push.fcmConfig", code: error?.code }, "FCM service account could not be read");
    return { ready: false, reason: "fcm_service_account_unreadable" };
  }
}

/**
 * The whole picture, for the settings surface and the operator's health read.
 * Cached, because the worker asks once per batch and reading a key file per
 * send would be both slow and noisy in an audit log.
 */
let cached = null;

export function pushProviderStatus(env = process.env, { refresh = false } = {}) {
  if (cached && !refresh) return cached;
  const enabled = pushEnabled(env);
  const environment = pushEnvironment(env);
  const apns = enabled ? apnsConfig(env) : { ready: false, reason: "push_disabled" };
  const fcm = enabled ? fcmConfig(env) : { ready: false, reason: "push_disabled" };
  cached = {
    enabled,
    environment,
    apns,
    fcm,
    // "Is push available at all on this platform" — what the client's settings
    // screen needs, with no credential detail in it.
    available: { ios: Boolean(apns.ready), android: Boolean(fcm.ready) },
  };
  return cached;
}

export function resetPushProviderCache() { cached = null; }

/**
 * The gate every send passes: this row's provider must be configured, its
 * environment must be this server's environment, and its namespace must be
 * the one namespace this server holds credentials for.
 */
export function assertSendableBinding(installation, status) {
  if (!status.enabled) return { ok: false, reason: "push_disabled" };

  const provider = installation.provider === "apns" ? status.apns : status.fcm;
  if (!provider?.ready) return { ok: false, reason: provider?.reason || "provider_not_configured" };

  if (installation.environment !== status.environment) {
    return { ok: false, reason: "environment_mismatch" };
  }
  if (installation.app_namespace !== provider.appNamespace) {
    return { ok: false, reason: "namespace_mismatch" };
  }
  return { ok: true, reason: null, provider };
}
