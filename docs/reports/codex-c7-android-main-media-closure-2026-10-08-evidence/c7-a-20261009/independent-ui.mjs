// Inspect the existing background WebView without launching, navigating,
// reading a conversation, changing notification state or changing settings.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const outFile = new URL('./independent-ui.json', import.meta.url);
if (existsSync(outFile)) throw new Error('Use a new evidence filename for another attempt');
const adb = (...args) => execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe', ['-s', 'R5GL54K932P', ...args], { encoding: 'utf8', timeout: 15000, maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const top = () => /topResumedActivity=ActivityRecord\{\S+ \S+ (\S+)/.exec(adb('shell', 'dumpsys', 'activity', 'activities'))?.[1] || null;
const notifications = () => {
  const text = adb('shell', "dumpsys notification | grep -E -A 60 'NotificationRecord\\(.*pkg=com.rorasocial.app' || true");
  return text.split(/\n(?=\s*NotificationRecord\()/).filter((block) => /NotificationRecord\(.*pkg=com\.rorasocial\.app/.test(block)).map((block) => ({ key: /key=([^\s:]+)/.exec(block.split('\n')[0])?.[1] || null, postTime: /\bpostTime=(\d+)/.exec(block)?.[1] || null, eventPrefix: /rora\.e=([^\s]+)/.exec(block)?.[1]?.slice(0, 8) || null }));
};
let ws, port, id = 0;
const pending = new Map();
const out = { startedAtUtc: new Date().toISOString(), R: 'b4642c052118e47f296f9373b494e0deb673d1ae', revision: 1, build: 'pr-10', observations: [] };
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const n = ++id;
  const timeout = setTimeout(() => { pending.delete(n); reject(new Error(`CDP timeout: ${method}`)); }, 12000);
  pending.set(n, (message) => { clearTimeout(timeout); message.error ? reject(new Error(`CDP failed: ${method}`)) : resolve(message.result); });
  ws.send(JSON.stringify({ id: n, method, params }));
});
const evaluate = async (expression) => {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error('Evaluation failed; private details omitted');
  return result.result?.value;
};
try {
  out.topBefore = top();
  assert.ok(out.topBefore?.startsWith('com.sec.android.app.launcher/'));
  out.notificationsBefore = notifications();
  const pid = adb('shell', 'pidof', 'com.rorasocial.app').split(/\s+/)[0];
  assert.match(pid, /^\d+$/);
  port = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`);
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(3000) })).json();
  const page = pages.find((entry) => entry.type === 'page' && entry.url.startsWith('https://localhost'));
  assert.ok(page);
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('CDP connection failed')); });
  ws.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (pending.has(message.id)) { const done = pending.get(message.id); pending.delete(message.id); done(message); return; }
    if (message.method !== 'Network.requestWillBeSent') return;
    const request = message.params.request;
    const url = new URL(request.url);
    if (url.origin !== 'https://api.rorasocial.com') return;
    out.observations.push({ atUtc: new Date().toISOString(), method: request.method, kind: /\/messages\/threads\/210(?:\/|$)/.test(url.pathname) ? 'thread210' : /\/messages\/threads\/\d+\/read$/.test(url.pathname) ? 'conversation-read' : url.pathname.includes('/push/') ? 'push-lifecycle' : 'other-api' });
  };
  await send('Network.enable');
  out.page = await evaluate(`(() => {
    const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden'; };
    const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    const named = ['Feed', 'Messages', 'Verses', 'Overview', 'Open menu', 'Settings', 'Edit profile'];
    const buttons = [...document.querySelectorAll('button')].filter(visible);
    const checks = buttons.map((button) => {
      const aria = button.getAttribute('aria-label') || '';
      const name = aria || button.textContent?.trim() || '';
      const bounds = rect(button);
      return { control: named.find((label) => name === label || name.startsWith(label + ' ')) || (aria.startsWith('Open inbox') ? 'Open inbox' : 'other-control'), named: Boolean(name || button.getAttribute('aria-labelledby')), disabled: button.disabled, tabIndex: button.tabIndex, role: button.getAttribute('role'), bounds, horizontalOverflow: Math.max(0, button.scrollWidth - button.clientWidth), withinViewportX: bounds.x >= -1 && bounds.x + bounds.w <= innerWidth + 1 };
    });
    const selectors = ['.main-profile-count-row span', '.profile-activity-deck-tab-label', '.main-profile-tabs button', '.main-profile-mobile-action span'];
    const layout = selectors.map((selector) => ({ selector, elements: [...document.querySelectorAll(selector)].filter(visible).map((el) => ({ rect: rect(el), overflowX: Math.max(0, el.scrollWidth - el.clientWidth), fontSize: getComputedStyle(el).fontSize, whiteSpace: getComputedStyle(el).whiteSpace })) }));
    const rules = [], skippedSheets = [];
    const visit = (list, condition = null) => { for (const rule of list) { if (rule.selectorText && /main-chat-inline-edit|main-chat-row-edited|main-chat-jump/.test(rule.selectorText)) rules.push({ selector: rule.selectorText, condition, style: rule.style.cssText }); if (rule.cssRules) visit(rule.cssRules, rule.conditionText || condition); } };
    for (const sheet of document.styleSheets) { try { visit(sheet.cssRules); } catch { skippedSheets.push(sheet.href ? new URL(sheet.href).origin : 'inline'); } }
    const root = getComputedStyle(document.documentElement);
    const variables = Object.fromEntries(['--rora-tone-000000-a1', '--rora-hue-d5ffe2-a1', '--rora-hue-ffa6ae-a82', '--rora-text-scale'].map((key) => [key, root.getPropertyValue(key).trim()]));
    return { route: location.pathname, searchPresent: Boolean(location.search), visibility: document.visibilityState, hidden: document.hidden, native: window.Capacitor?.isNativePlatform(), conversationMounted: Boolean(document.querySelector('.main-chat-head')), width: innerWidth, height: innerHeight, dpr: devicePixelRatio, documentWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, textScale: document.documentElement.getAttribute('data-rora-text-scale'), controls: checks, layout, installedRules: rules, skippedSheets, variables, editFormMounted: Boolean(document.querySelector('.main-chat-inline-edit')), downButtonMounted: Boolean(document.querySelector('.main-chat-jump')) };
  })()`);
  assert.equal(out.page.route, '/profile/mr.jj');
  assert.equal(out.page.conversationMounted, false);
  assert.equal(out.page.hidden, true);
  const ax = await send('Accessibility.getFullAXTree');
  const allowed = new Set(['Feed', 'Messages', 'Verses', 'Overview', 'Open menu', 'Settings', 'Edit profile']);
  out.accessibility = { totalNodes: ax.nodes?.length || 0, ignoredNodes: (ax.nodes || []).filter((node) => node.ignored).length, controls: (ax.nodes || []).filter((node) => !node.ignored && ['button', 'tab', 'textbox'].includes(node.role?.value)).map((node) => ({ role: node.role.value, namePresent: Boolean(node.name?.value), control: allowed.has(node.name?.value) ? node.name.value : String(node.name?.value || '').startsWith('Open inbox') ? 'Open inbox' : 'other-control', focusable: node.properties?.find((prop) => prop.name === 'focusable')?.value?.value ?? null, disabled: node.properties?.find((prop) => prop.name === 'disabled')?.value?.value ?? false })) };
  const cookies = await send('Network.getCookies', { urls: ['https://api.rorasocial.com'] });
  out.sessionHashes = (cookies.cookies || []).filter((cookie) => cookie.name === 'connect.sid').map((cookie) => createHash('sha256').update(cookie.value).digest('hex'));
  out.recoverySha256 = await evaluate(`(async () => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(localStorage.getItem('rora.recovery.v1') || '')))].map((v) => v.toString(16).padStart(2, '0')).join(''))()`);
  out.osSettings = { fontScale: adb('shell', 'settings', 'get', 'system', 'font_scale'), touchExplorationEnabled: adb('shell', 'settings', 'get', 'secure', 'touch_exploration_enabled'), animatorScale: adb('shell', 'settings', 'get', 'global', 'animator_duration_scale') };
  out.topAfter = top();
  out.notificationsAfter = notifications();
  assert.equal(out.topAfter, out.topBefore);
  out.notificationMetadataUnchanged = JSON.stringify(out.notificationsBefore) === JSON.stringify(out.notificationsAfter);
  out.unresolvedThreadRequests = out.observations.filter((event) => event.kind === 'thread210').length;
  out.readRequests = out.observations.filter((event) => event.kind === 'conversation-read').length;
  assert.equal(out.unresolvedThreadRequests, 0); assert.equal(out.readRequests, 0);
  out.limitations = ['Background WebView inspection only; no actual TalkBack speech/activation or foreground visual acceptance.', 'Edit form/down button are not mounted on the current profile; installed CSS is inspected without opening any conversation.'];
} catch (error) {
  out.error = error.message; process.exitCode = 1;
} finally {
  ws?.close();
  if (port) { adb('forward', '--remove', `tcp:${port}`); out.temporaryForwardRemoved = true; }
  out.finishedAtUtc = new Date().toISOString();
  writeFileSync(outFile, JSON.stringify(out, null, 2) + '\n');
}
process.stdout.write(JSON.stringify({ error: out.error || null, page: out.page && { route: out.page.route, hidden: out.page.hidden, viewport: [out.page.width, out.page.height], bodyWidth: out.page.bodyWidth, textScale: out.page.textScale, visibleControls: out.page.controls.length, unnamedControls: out.page.controls.filter((item) => !item.named).length, clippedControls: out.page.controls.filter((item) => item.horizontalOverflow > 1).length, rules: out.page.installedRules.length }, accessibility: out.accessibility, notificationsUnchanged: out.notificationMetadataUnchanged, unresolvedThreadRequests: out.unresolvedThreadRequests, readRequests: out.readRequests, temporaryForwardRemoved: out.temporaryForwardRemoved }) + '\n');
