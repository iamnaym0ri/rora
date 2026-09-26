import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import axios from '../axios.jsx';
import { nativeSessionBoundary } from './sessionBoundary.js';
let activeCleanup;
export async function startPushProof(onMessage) {
  if (import.meta.env?.VITE_MOBILE_PUSH_PROOF !== '1') throw new Error('Trial notifications are disabled.');
  if (activeCleanup) await activeCleanup();
  const version = nativeSessionBoundary.capture();
  let permission = await PushNotifications.checkPermissions();
  if (permission.receive === 'prompt') permission = await PushNotifications.requestPermissions();
  if (permission.receive !== 'granted') throw new Error('Notifications are off. You can change this in phone settings.');
  const handles = [];
  let done = false;
  let unregisterBoundary = () => {};
  async function cleanup() {
    if (done) return;
    done = true;
    await axios.post('/rora/main/mobile-trial/push-proof/remove').catch(() => {});
    await Promise.all(handles.map(handle => handle.remove()));
    await PushNotifications.unregister().catch(() => {});
    unregisterBoundary();
    activeCleanup = null;
  }
  activeCleanup = cleanup;
  unregisterBoundary = nativeSessionBoundary.register(() => { void cleanup(); });
  handles.push(await PushNotifications.addListener('registration', async ({ value }) => {
    if (done || !nativeSessionBoundary.current(version)) return;
    try {
      await axios.post('/rora/main/mobile-trial/push-proof/register', { platform: Capacitor.getPlatform(), token: value });
      if (!done) onMessage('Registered for one test notification; registration expires in 10 minutes.');
    } catch { if (!done) onMessage('This account is not enabled for notification testing.'); await cleanup(); }
  }));
  handles.push(await PushNotifications.addListener('registrationError', () => { onMessage('Push registration failed. Check the trial configuration.'); void cleanup(); }));
  handles.push(await PushNotifications.addListener('pushNotificationReceived', () => { if (!done && nativeSessionBoundary.current(version)) onMessage('Test notification received while open.'); }));
  if (!nativeSessionBoundary.current(version)) { await cleanup(); throw new Error('Account changed. Start the test again.'); }
  try { await PushNotifications.register(); } catch (error) { await cleanup(); throw error; }
  return cleanup;
}
