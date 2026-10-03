// Round 2 A4 accessibility: on the A16, the WebView's own accessibility tree (what TalkBack reads) for controls with
// no accessible name, per screen. Reports roles, element classes and counts only; no page text is recorded except
// the names of the specific controls fixed this round (to show they are named).
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression })).result?.result?.value;
const go = (path) => evaluate(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); return location.pathname; })()`);
const clickText = (re) => evaluate(`(() => { const b = [...document.querySelectorAll('button, a, [role=tab], [role=button]')].find((x) => x.checkVisibility() && ${re}.test(x.textContent.trim())); b?.click(); return Boolean(b); })()`);
const ROLES = new Set(['button', 'combobox', 'textbox', 'link', 'checkbox', 'switch', 'slider', 'listbox', 'menuitem', 'tab', 'searchbox', 'spinbutton', 'radio', 'PopUpButton', 'MenuListPopup', 'textField', 'TextField']);
await send('DOM.enable'); await send('Accessibility.enable');
async function audit(label) {
  const { result } = await send('Accessibility.getFullAXTree', {});
  const nodes = result?.nodes || [];
  const unnamed = [];
  let controls = 0;
  for (const n of nodes) {
    if (n.ignored) continue;
    const role = n.role?.value;
    if (!ROLES.has(role)) continue;
    controls += 1;
    const name = String(n.name?.value ?? '').trim();
    if (name) continue;
    let cls = null;
    if (n.backendDOMNodeId) {
      const d = await send('DOM.describeNode', { backendNodeId: n.backendDOMNodeId });
      const attrs = d.result?.node?.attributes || [];
      const i = attrs.indexOf('class');
      cls = `${d.result?.node?.localName}${i >= 0 ? '.' + attrs[i + 1].trim().split(/\s+/).slice(0, 2).join('.') : ''}`;
    }
    unnamed.push(`${role} ${cls}`);
  }
  return { screen: label, controls, unnamed: unnamed.length, which: [...new Set(unnamed)].slice(0, 12) };
}
const out = [];
const named = async (selector) => evaluate(`JSON.stringify([...document.querySelectorAll(${JSON.stringify(selector)})].filter((e) => e.checkVisibility()).map((e) => e.getAttribute('aria-label')))`);
await go('/settings'); await sleep(2500);
out.push({ route: await evaluate('location.pathname'), ...await audit('settings') });
for (const tab of ['Appearance', 'Notifications', 'Account', 'Privacy']) {
  if (await clickText(`/^${tab}$/i`)) { await sleep(1800); const a = await audit(`settings / ${tab}`); if (tab === 'Appearance') a.selectNames = await named('select'); out.push(a); }
  else out.push({ screen: `settings / ${tab}`, skipped: 'tab not found' });
}
await go('/main/messages'); await sleep(2500);
out.push({ route: await evaluate('location.pathname'), ...await audit('messages list') });
await go('/main/feed'); await sleep(2500);
out.push({ route: await evaluate('location.pathname'), ...await audit('feed') });
await go('/main/verses'); await sleep(2500);
out.push({ route: await evaluate('location.pathname'), ...await audit('verse hub') });
await go('/main/overview'); await sleep(2500);
out.push({ route: await evaluate('location.pathname'), ...await audit('overview') });
await go('/profile/mr.jj'); await sleep(2500);
out.push({ route: await evaluate('location.pathname'), ...await audit('own profile') });
await go('/settings'); await sleep(1500);
ws.close();
console.log(JSON.stringify(out, null, 1));
process.exit(0);
