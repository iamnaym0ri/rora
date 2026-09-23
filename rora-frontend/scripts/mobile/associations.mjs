import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
/**
 * `apsEnvironment` names which APNs host the signed build will talk to.
 *
 * It is part of the ENTITLEMENT, not of the payload, and Apple treats the two
 * environments as separate universes: a token minted under `development` is
 * refused by the production host with `BadDeviceToken`. That is also why the
 * server records an environment on every installation row and refuses to send
 * across it.
 *
 * Defaults to `development`, because a production claim on an unsigned trial
 * build would be a lie about a capability nobody has enrolled for yet.
 */
export function associationResources(teamId, fingerprint, host, apsEnvironment = 'development') {
  if (!/^[A-Z0-9]{10}$/.test(teamId) || /^0+$/.test(teamId)) throw new Error('An actual Apple Team ID is required');
  if (!/^([A-F0-9]{2}:){31}[A-F0-9]{2}$/.test(fingerprint)) throw new Error('Use the installed build signing certificate SHA-256 fingerprint');
  if (!/^[a-z0-9.-]+$/.test(host) || host.endsWith('.invalid') || ['rorasocial.com','api.rorasocial.com','www.rorasocial.com'].includes(host)) throw new Error('Select the approved test host');
  if (!['development','production'].includes(apsEnvironment)) throw new Error('aps-environment must be development or production');
  return {
    apple: { applinks: { details: [{ appIDs: [`${teamId}.com.rorasocial.trial`], components: ['/app','/s/*','/verse/*','/join/*','/profile/*','/main/*','/showcase/*','/p/*'].map(path => ({ '/': path })) }] } },
    android: [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'com.rorasocial.trial', sha256_cert_fingerprints: [fingerprint] } }],
    // One entitlements file, carrying every claim the signed build needs.
    // Two files would mean whichever was copied last silently dropped the
    // other's capability — an app that opens links but never registers for
    // notifications, or the reverse, with nothing saying why.
    entitlements: `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>com.apple.developer.associated-domains</key><array><string>applinks:${host}</string></array><key>aps-environment</key><string>${apsEnvironment}</string></dict></plist>\n`,
  };
}
if (process.argv[1]?.endsWith('/associations.mjs')) {
  const resources = associationResources(process.env.RORA_TRIAL_APPLE_TEAM_ID, process.env.RORA_TRIAL_ANDROID_CERT_SHA256, process.env.RORA_TRIAL_LINK_HOST, process.env.RORA_TRIAL_APS_ENVIRONMENT || 'development');
  const output = resolve(process.argv[2] || '../docs/mobile/staging/.local/associations');
  mkdirSync(resolve(output,'.well-known'),{recursive:true});
  writeFileSync(resolve(output,'.well-known/apple-app-site-association'),JSON.stringify(resources.apple,null,2)+'\n');
  writeFileSync(resolve(output,'.well-known/assetlinks.json'),JSON.stringify(resources.android,null,2)+'\n');
  writeFileSync(resolve(output,'App.entitlements'),resources.entitlements);
  process.stdout.write('Association and notification entitlements prepared. Enabling Push Notifications on the App ID, regenerating the profile, signing and device verification remain separate steps.\n');
}
