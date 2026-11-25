// node ceval.mjs <url-regex> "<js>" : evaluate in the Chrome tab whose URL matches (via rec.mjs's tcp:9228 forward).
// Prints only the expression's value; never lists other tabs.
const [re, expr] = process.argv.slice(2);
const list = await (await fetch('http://127.0.0.1:9228/json/list')).json();
const t = list.find((x) => x.type === 'page' && new RegExp(re).test(x.url));
if (!t) { console.log(JSON.stringify({ error: 'no matching tab' })); process.exit(0); }
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
const res = await new Promise((resolve) => {
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id === 1) resolve(m); };
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } }));
});
console.log(JSON.stringify(res.result?.result?.value ?? res.result?.exceptionDetails?.text ?? null));
ws.close();
