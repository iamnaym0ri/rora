import { trialConfig } from './config.mjs';

/**
 * The identity of a native artifact, resolved in one place.
 *
 * Phase 6 shipped one profile: the trial. Its origin guard REFUSES the
 * production hostnames on purpose, because a device trial pointed at
 * production is how a test account ends up in real data. That rule is correct
 * for a trial and exactly wrong for a release, which must point at production
 * and nowhere else — so a release is a separate channel with its own rules
 * rather than a flag that loosens the trial's.
 *
 * ─── WHY NOTHING HERE HAS A RELEASE DEFAULT ────────────────────────────────
 *
 * Every trial value has a default, because a provisional identity that nobody
 * has approved is honest about being provisional. No release value does. An
 * app id, a version, a build number and a link host are decisions someone
 * makes and signs their name to; a default would be this script inventing the
 * answer and the build then agreeing with it. Missing input is an error that
 * names the variable, not a fallback.
 */

const TRIAL = Object.freeze({
  appId: 'com.rorasocial.trial',
  appName: 'Rora Trial',
  version: '1.0',
  build: 1,
  linkHost: 'mobile-trial.invalid',
});

/** Loopback and private ranges: unreachable from a phone, and not a real origin. */
const UNREACHABLE = /^(127\.|0\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

function requiredOrigin(value, name) {
  let url;
  try { url = new URL(value); } catch { throw new Error(`${name} must be an explicit HTTPS origin`); }
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error(`${name} must be an HTTPS origin without credentials, path or query`);
  }
  if (url.hostname === 'localhost' || UNREACHABLE.test(url.hostname)) {
    throw new Error(`${name}: use a device-reachable hostname with trusted TLS`);
  }
  if (url.hostname.endsWith('.invalid') || url.hostname.endsWith('.test')) {
    throw new Error(`${name}: a placeholder host cannot be shipped in a release artifact`);
  }
  return url.origin;
}

/** Reverse-DNS, as both stores require and as Gradle and Xcode will accept. */
function applicationId(value) {
  const id = String(value || '').trim();
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(id)) {
    throw new Error('RORA_APP_ID must be a lowercase reverse-DNS identifier, for example com.example.app');
  }
  if (id.endsWith('.trial')) {
    throw new Error('RORA_APP_ID still names the trial identity; a release needs the approved application id');
  }
  return id;
}

function linkHost(value) {
  const host = String(value || '').trim().toLowerCase();
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) || host.endsWith('.invalid') || host.endsWith('.test')) {
    throw new Error('RORA_LINK_HOST must be the real host that serves the association files');
  }
  return host;
}

/**
 * Android's versionCode is a monotonic integer the store orders updates by, and
 * iOS's CFBundleVersion is the same idea. A version string is what a person
 * reads. They are different things and a release supplies both.
 */
function buildNumber(value) {
  const build = Number(String(value ?? '').trim());
  if (!Number.isInteger(build) || build < 1 || build > 2_100_000_000) {
    throw new Error('RORA_APP_BUILD must be a positive integer, higher than the last one submitted');
  }
  return build;
}

function marketingVersion(value) {
  const version = String(value || '').trim();
  if (!/^\d+\.\d+(\.\d+)?$/.test(version)) {
    throw new Error('RORA_APP_VERSION must look like 1.2 or 1.2.3');
  }
  return version;
}

/**
 * What the build knows about signing. It deliberately does not read, open or
 * validate a key here — only whether the inputs were named — so this module
 * stays safe to print. `required` is how a release pipeline says "an unsigned
 * artifact is a failure, not an outcome".
 */
export function signingIntent(env = process.env) {
  const named = ['RORA_ANDROID_KEYSTORE', 'RORA_ANDROID_KEYSTORE_PASSWORD',
    'RORA_ANDROID_KEY_ALIAS', 'RORA_ANDROID_KEY_PASSWORD'];
  const present = named.filter((key) => String(env[key] || '').length > 0);
  const required = String(env.RORA_REQUIRE_SIGNING || '') === '1';
  if (present.length && present.length < named.length) {
    const missing = named.filter((key) => !present.includes(key));
    throw new Error(`Android signing is half-configured; missing ${missing.join(', ')}`);
  }
  const configured = present.length === named.length;
  if (required && !configured) {
    throw new Error('RORA_REQUIRE_SIGNING=1 but no keystore was supplied; refusing to produce an artifact that only looks signed');
  }
  return { configured, required };
}

export function resolveProfile(env = process.env, { allowPlaceholders = false } = {}) {
  const channel = String(env.RORA_RELEASE_CHANNEL || 'trial').trim().toLowerCase();
  if (channel !== 'trial' && channel !== 'release') {
    throw new Error("RORA_RELEASE_CHANNEL must be 'trial' or 'release'");
  }

  if (channel === 'trial') {
    // Unchanged Phase 6 behaviour, including its refusal of production.
    const { apiOrigin, siteOrigin, configured } = trialConfig(env, { allowPlaceholders });
    return Object.freeze({
      channel, apiOrigin, siteOrigin, configured,
      appId: TRIAL.appId,
      appName: TRIAL.appName,
      version: String(env.RORA_APP_VERSION || TRIAL.version),
      build: Number(env.RORA_APP_BUILD || TRIAL.build),
      linkHost: String(env.RORA_TRIAL_LINK_HOST || TRIAL.linkHost),
      provisionalIdentity: true,
      signing: signingIntent(env),
    });
  }

  return Object.freeze({
    channel,
    apiOrigin: requiredOrigin(env.VITE_BACKEND_URL, 'VITE_BACKEND_URL'),
    siteOrigin: requiredOrigin(env.VITE_MOBILE_SITE_ORIGIN, 'VITE_MOBILE_SITE_ORIGIN'),
    configured: true,
    appId: applicationId(env.RORA_APP_ID),
    appName: String(env.RORA_APP_NAME || '').trim() || (() => {
      throw new Error('RORA_APP_NAME must be the display name the store listing uses');
    })(),
    version: marketingVersion(env.RORA_APP_VERSION),
    build: buildNumber(env.RORA_APP_BUILD),
    linkHost: linkHost(env.RORA_LINK_HOST),
    provisionalIdentity: false,
    signing: signingIntent(env),
  });
}

/** Everything a reviewer needs to identify an artifact, and nothing secret. */
export function describeProfile(profile) {
  return {
    channel: profile.channel,
    appId: profile.appId,
    appName: profile.appName,
    version: profile.version,
    build: profile.build,
    linkHost: profile.linkHost,
    apiOrigin: profile.apiOrigin,
    siteOrigin: profile.siteOrigin,
    configured: profile.configured,
    provisionalIdentity: profile.provisionalIdentity,
    signing: profile.signing.configured ? 'configured' : 'absent',
  };
}
