import { Capacitor } from '@capacitor/core';
import { buildInstalledClientHeader } from '../main/contracts/installedClient.js';
import { createAppVersionPolicy } from './appVersionPolicy.js';

const bundled = import.meta.env?.VITE_MOBILE_BUNDLED === '1' || import.meta.env?.VITE_MOBILE_TRIAL === '1';
const platform = bundled ? import.meta.env?.VITE_MOBILE_PLATFORM || (Capacitor.isNativePlatform() ? Capacitor.getPlatform() : null) : null;
export const installedClientHeader = bundled ? buildInstalledClientHeader({
  platform, appVersion: import.meta.env?.VITE_MOBILE_APP_VERSION, build: import.meta.env?.VITE_MOBILE_APP_BUILD,
}) : null;
export const appVersionPolicy = createAppVersionPolicy(installedClientHeader ? platform : null);
