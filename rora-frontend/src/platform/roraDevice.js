import { registerPlugin } from '@capacitor/core';

// The app's own Capacitor plugin (Android: RoraDevicePlugin.java; iOS: its
// counterpart). One proxy for every caller.
export const RoraDevice = registerPlugin('RoraDevice');
