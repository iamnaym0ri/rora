import { SHARE_HOSTS } from './shareLinks.js';

// Rora's own link hosts. Release 2.2.19k adds the short-link hosts (post., invite., profile.rorasocial.com), which the
// app and the server now hand out; without them every external share of a short link failed. The Android
// (RoraSharePlugin.java) and iOS (RoraSharePolicy.swift) copies of this list must stay the same.
export const SHARE_URL_HOSTS = Object.freeze(['rorasocial.com', 'app.rorasocial.com',
  ...Object.values(SHARE_HOSTS).map(origin => new URL(origin).hostname)]);

export function trustedShareUrl(value) {
  if (typeof value !== 'string' || /[\s\\]/.test(value) || new TextEncoder().encode(value).length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && SHARE_URL_HOSTS.includes(url.hostname)
      && !url.username && !url.password && !url.port && !url.hash ? url.href : null;
  } catch { return null; }
}

export const SOCIAL_TARGETS = Object.freeze({
  instagram: 'https://www.instagram.com/', tiktok: 'https://www.tiktok.com/',
  x: 'https://x.com/intent/post', discord: 'https://discord.com/app',
});

// Injectable so copy/paint/open ordering and cancellation can be verified without
// a device, clipboard writes, or sending anything to another application.
export async function performExternalShare(action, url, { platform, native, web, copied, paint }) {
  const link = trustedShareUrl(url);
  if (!link) throw new Error('Invalid Rora share link');
  const bridge = platform === 'web' ? web : native;
  if (action === 'copy') { await bridge.copyLink({ url: link }); copied('Copied'); return; }
  if (action === 'share') return bridge.share({ url: link });
  if (!Object.hasOwn(SOCIAL_TARGETS, action)) throw new Error('Invalid share target');
  try {
    await bridge.copyLink({ url: link });
    copied('Copied');
    await paint();
    let result = await bridge.openApp({ target: action, url: link });
    if (platform === 'android' && result?.needsCopy) {
      result = await bridge.openApp({ target: action, url: link, launchOnly: true });
    }
    // An absent native app should offer the system's available destinations.
    if (platform !== 'web' && ((result?.destination === 'web' && action !== 'x') || result?.opened === false)) return bridge.share({ url: link });
    return result;
  } catch (error) {
    if (platform === 'web' || error?.name === 'AbortError') throw error;
    return bridge.share({ url: link });
  }
}
