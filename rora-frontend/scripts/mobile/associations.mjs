import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * The two files a domain has to serve before a link opens the app, and the
 * entitlements the signed build has to carry to match them.
 *
 * ─── WHY THE ANDROID FINGERPRINT IS A LIST ─────────────────────────────────
 *
 * It used to be one value, which was right when the only signature was a
 * locally generated trial key. Play App Signing makes it wrong: Google holds
 * the app signing key, the developer holds a separate upload key, and new apps
 * are enrolled in quantum-ready hybrid signing, which adds a post-quantum
 * ML-DSA key on top of the classical RSA one. Google's own instruction is to
 * register every resulting fingerprint.
 *
 * An `assetlinks.json` carrying only one of them does not fail loudly. Link
 * verification simply does not match, `autoVerify` quietly gives up, and the
 * app stops opening its own links for whichever devices got the build signed
 * with the key that is missing — which looks like a routing bug for weeks.
 * So this takes a list, de-duplicates it, and refuses an empty one.
 *
 * Checked against Google's Play App Signing documentation on September 23,
 * 2026. Read the exact fingerprints out of Play Console rather than assuming
 * how many there are.
 *
 * ─── WHY apsEnvironment IS EXPLICIT ────────────────────────────────────────
 *
 * It names which APNs host the signed build will talk to. It is part of the
 * ENTITLEMENT, not of the payload, and Apple treats the two environments as
 * separate universes: a token minted under `development` is refused by the
 * production host with `BadDeviceToken`. That is also why the server records
 * an environment on every installation row and refuses to send across it.
 *
 * Defaults to `development`, because a production claim on an unsigned build
 * would be a lie about a capability nobody has enrolled for yet.
 */

// The paths that belong to the app rather than to the marketing site. `/p/*`
// is included deliberately: Phase 6 kept outreach previews on their browser
// fallback, and a claimed path the app cannot render would be worse than a
// link that opens the browser on purpose.
const APP_LINK_PATHS = ['/app', '/s/*', '/verse/*', '/join/*', '/profile/*', '/main/*', '/showcase/*', '/p/*'];

const FINGERPRINT = /^([A-F0-9]{2}:){31}[A-F0-9]{2}$/;

function normaliseFingerprints(input) {
  const values = (Array.isArray(input) ? input : String(input || '').split(/[\s,]+/))
    .map((value) => String(value || '').trim().toUpperCase())
    .filter(Boolean);
  const unique = [...new Set(values)];
  if (!unique.length) throw new Error('At least one signing certificate SHA-256 fingerprint is required');
  for (const value of unique) {
    if (!FINGERPRINT.test(value)) {
      throw new Error(`Not a SHA-256 certificate fingerprint: ${value.slice(0, 16)}…`);
    }
  }
  return unique;
}

function assertHost(host, { allowProduction }) {
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(String(host || ''))) throw new Error('Select an approved host');
  if (host.endsWith('.invalid')) throw new Error('A placeholder host cannot serve association files');
  // The trial must not claim the production domain; a release must.
  if (!allowProduction && ['rorasocial.com', 'api.rorasocial.com', 'www.rorasocial.com'].includes(host)) {
    throw new Error('Select the approved test host');
  }
  return host;
}

/**
 * The Android half alone. Android verification needs nothing from Apple, so an
 * Android build can be associated before Apple enrollment exists; the full
 * resources below produce exactly this for their `android` entry.
 */
export function androidAssetLinks(fingerprint, appId) {
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(String(appId || ''))) throw new Error('appId must be a reverse-DNS identifier');
  return [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: appId, sha256_cert_fingerprints: normaliseFingerprints(fingerprint) },
  }];
}

export function associationResources(teamId, fingerprint, host, apsEnvironment = 'development', options = {}) {
  const { appId = 'com.rorasocial.trial', allowProduction = false, webHost = null } = options;
  if (!/^[A-Z0-9]{10}$/.test(teamId) || /^0+$/.test(teamId)) throw new Error('An actual Apple Team ID is required');
  const fingerprints = normaliseFingerprints(fingerprint);
  assertHost(host, { allowProduction });
  const hosts = [...new Set([host, ...(webHost ? [assertHost(webHost, { allowProduction })] : [])])];
  if (!['development', 'production'].includes(apsEnvironment)) throw new Error('aps-environment must be development or production');
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(appId)) throw new Error('appId must be a reverse-DNS identifier');

  return {
    apple: {
      applinks: {
        details: [{ appIDs: [`${teamId}.${appId}`], components: APP_LINK_PATHS.flatMap((path) => path === '/s/*'
          ? [{ '/': path, '?': { rora_web: '1' }, exclude: true,
            comment: 'MAIN-B5: the web-open copy of a share link stays in the browser' }, { '/': path }]
          : [{ '/': path }]) }],
      },
    },
    android: androidAssetLinks(fingerprints, appId),
    // One entitlements file, carrying every claim the signed build needs.
    // Two files would mean whichever was copied last silently dropped the
    // other's capability — an app that opens links but never registers for
    // notifications, or the reverse, with nothing saying why.
    // Conversation notifications (contract v2) add two: the Communication
    // Notifications capability (the sender's name and picture), and a keychain
    // group shared with the notification service extension for its display
    // credential. The app's own identifier stays first, so the app's default
    // keychain group does not change. Xcode expands both build settings.
    entitlements: `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>com.apple.developer.associated-domains</key><array>${hosts.map(value => `<string>applinks:${value}</string>`).join('')}</array><key>aps-environment</key><string>${apsEnvironment}</string><key>com.apple.developer.usernotifications.communication</key><true/><key>keychain-access-groups</key><array><string>$(AppIdentifierPrefix)$(RORA_APP_ID)</string><string>$(AppIdentifierPrefix)$(RORA_APP_ID).notifications</string></array></dict></plist>\n`,
  };
}

if (process.argv[1]?.endsWith('/associations.mjs')) {
  // `RORA_ANDROID_CERT_SHA256` accepts several fingerprints, comma- or
  // whitespace-separated. The trial variable is still read so the Phase 5
  // instructions keep working unchanged.
  const fingerprints = process.env.RORA_ANDROID_CERT_SHA256 || process.env.RORA_TRIAL_ANDROID_CERT_SHA256;
  const release = String(process.env.RORA_RELEASE_CHANNEL || '').toLowerCase() === 'release';
  const outputArg = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
  if (process.argv.includes('--android-only')) {
    // Before Apple enrollment: write only assetlinks.json. The Apple file and
    // entitlements are generated later, from the same fingerprints, by a full run.
    const android = androidAssetLinks(fingerprints, process.env.RORA_APP_ID || 'com.rorasocial.trial');
    const output = resolve(outputArg || '../docs/mobile/staging/.local/associations');
    mkdirSync(resolve(output, '.well-known'), { recursive: true });
    writeFileSync(resolve(output, '.well-known/assetlinks.json'), `${JSON.stringify(android, null, 2)}\n`);
    process.stdout.write(`assetlinks.json prepared for ${android[0].target.package_name} with ${android[0].target.sha256_cert_fingerprints.length} fingerprint(s); no Apple file written.\n`);
    process.exit(0);
  }
  const resources = associationResources(
    process.env.RORA_APPLE_TEAM_ID || process.env.RORA_TRIAL_APPLE_TEAM_ID,
    fingerprints,
    process.env.RORA_LINK_HOST || process.env.RORA_TRIAL_LINK_HOST,
    process.env.RORA_APS_ENVIRONMENT || process.env.RORA_TRIAL_APS_ENVIRONMENT || (release ? 'production' : 'development'),
    { appId: process.env.RORA_APP_ID || 'com.rorasocial.trial', allowProduction: release,
      webHost: release ? new URL(process.env.VITE_MOBILE_SITE_ORIGIN).hostname : null },
  );
  const output = resolve(outputArg || '../docs/mobile/staging/.local/associations');
  mkdirSync(resolve(output, '.well-known'), { recursive: true });
  writeFileSync(resolve(output, '.well-known/apple-app-site-association'), `${JSON.stringify(resources.apple, null, 2)}\n`);
  writeFileSync(resolve(output, '.well-known/assetlinks.json'), `${JSON.stringify(resources.android, null, 2)}\n`);
  writeFileSync(resolve(output, 'App.entitlements'), resources.entitlements);
  process.stdout.write(
    `Association and notification entitlements prepared for ${resources.android[0].target.package_name} `
    + `with ${resources.android[0].target.sha256_cert_fingerprints.length} Android fingerprint(s).\n`
    + 'Enabling Push Notifications on the App ID, regenerating the profile, signing, serving the files and device verification remain separate steps.\n',
  );
}
