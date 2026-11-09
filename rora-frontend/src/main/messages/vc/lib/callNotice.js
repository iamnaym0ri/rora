// What a call notice is about, for the island's title and picture (owner,
// 9 Nov 2026: call errors use the message island's look, not a banner).
export function callNoticeTopic(text) {
  const value = String(text || '');
  if (/camera or microphone|camera and microphone/i.test(value)) return { title: 'Camera and microphone', icon: 'camera' };
  if (/camera|video/i.test(value)) return { title: 'Camera', icon: 'camera' };
  if (/deafen|audio|speaker|headset/i.test(value)) return { title: 'Call audio', icon: 'audio' };
  if (/microphone|mute/i.test(value)) return { title: 'Microphone', icon: 'microphone' };
  return { title: 'Call', icon: 'call' };
}

// A notice with something to do (Try again, Settings, Enable audio) stays until
// it is used or swiped away; any other notice leaves after 8 seconds, as the
// message island does.
export const CALL_NOTICE_MS = 8000;
export const callNoticeStays = notice => Boolean(notice?.action);

// The island's Settings action for access that is off (native phones only): opens Rora's page in Settings.
export function accessSettingsAction(text, { native, isAccessOff, openSettings }) {
  if (!native || !isAccessOff(text)) return null;
  return { label: 'Settings', closes: true, run: () => { void Promise.resolve().then(() => openSettings()).catch(() => {}); } };
}
