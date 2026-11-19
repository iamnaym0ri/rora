import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Browser } from '@capacitor/browser';
import { externalHttps, parseInternalDestination, shortLinkPath } from './urlPolicy.js';

/**
 * Is this the bundled app rather than the website?
 *
 * The name is Phase 1's, from when the bundled build and the trial were the
 * same thing. They are not any more — a release channel is also a bundled
 * build — so this reads the bundled flag, and `isTrialChannel` below answers
 * the narrower question. `verseNav.jsx` already imports this as
 * `isInstalledBuild`, which is what it has always meant.
 *
 * The older flag is still honoured so a bundle built before this change keeps
 * working; a release build sets only the new one.
 */
export const isNativeTrial = () =>
  (import.meta.env.VITE_MOBILE_BUNDLED === '1' || import.meta.env.VITE_MOBILE_TRIAL === '1')
  && Capacitor.isNativePlatform();

/** Specifically the provisional trial identity, for trial-only affordances. */
export const isTrialChannel = () => import.meta.env.VITE_MOBILE_TRIAL === '1' && Capacitor.isNativePlatform();
/** The bundled iOS app, whose file inputs open iOS's own Photo Library / Take Photo / Choose File menu. */
export const isNativeIOS = () => isNativeTrial() && Capacitor.getPlatform() === 'ios';
export const trialSiteOrigin = () => import.meta.env.VITE_MOBILE_SITE_ORIGIN;
/** Exact associated hosts; links Rora creates still use the configured website origin. */
export const appLinkOrigins = () => [...new Set(['https://rorasocial.com', 'https://app.rorasocial.com', 'https://www.rorasocial.com', import.meta.env.VITE_MOBILE_LINK_ORIGIN].filter(Boolean))];
export async function shareCanonicalLink(url, title) {
  // Release 2.2.19k: a short link (post., invite., profile.rorasocial.com) is shared exactly as it is.
  const short = shortLinkPath(url) ? new URL(url).href : null;
  const path = short ? null : parseInternalDestination(url, trialSiteOrigin());
  if (!isNativeTrial() || (!short && !path)) throw new Error('This link is not available for native sharing');
  return Share.share({ title: title || 'Rora', url: short || new URL(path, trialSiteOrigin()).href, dialogTitle: 'Share Rora link' });
}
export async function openExternal(value) {
  const url = externalHttps(value);
  if (!url) throw new Error('Unsupported external link');
  const api = import.meta.env?.VITE_BACKEND_URL || import.meta.env?.VITE_API_BASE_URL;
  if (api && new URL(url).origin === new URL(api).origin) throw new Error('API links must open inside Rora');
  return Browser.open({ url });
}
