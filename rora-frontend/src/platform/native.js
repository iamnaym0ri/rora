import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Browser } from '@capacitor/browser';
import { externalHttps, parseInternalDestination } from './urlPolicy.js';

export const isNativeTrial = () => import.meta.env.VITE_MOBILE_TRIAL === '1' && Capacitor.isNativePlatform();
export const trialSiteOrigin = () => import.meta.env.VITE_MOBILE_SITE_ORIGIN;
export async function shareCanonicalLink(url, title) {
  const path = parseInternalDestination(url, trialSiteOrigin());
  if (!isNativeTrial() || !path) throw new Error('This link is not available for native sharing');
  return Share.share({ title: title || 'Rora', url: new URL(path, trialSiteOrigin()).href, dialogTitle: 'Share Rora link' });
}
export async function openExternal(value) {
  const url = externalHttps(value);
  if (!url) throw new Error('Unsupported external link');
  return Browser.open({ url });
}
