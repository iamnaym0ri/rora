// Executes as an ordinary external browser module, never through privileged CDP evaluation.
import { ready } from '/module.js';
const state = window.cspFixture = { ready, violations: [], results: {} };
document.addEventListener('securitypolicyviolation', event => state.violations.push(event.effectiveDirective));
const results = state.results;
const attempt = async fn => { try { return await fn(); } catch { return false; } };
const script = (src, text) => new Promise(resolve => {
  const node = document.createElement('script');
  node.onload = () => resolve(true); node.onerror = () => resolve(false);
  if (src) node.src = src; else node.textContent = text;
  document.body.append(node);
  if (!src) resolve(true);
});
const pixel = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="blue"/></svg>';
const image = async src => { const node = new Image(); node.src = src; await node.decode(); return node.naturalWidth === 8; };
const connection = url => new Promise(resolve => {
  const socket = new WebSocket(url);
  socket.onopen = () => { socket.close(); resolve(true); };
  socket.onerror = () => { socket.close(); resolve(false); };
});
async function run() {
  results.module = ready;
  await document.fonts.ready;
  results.font = document.fonts.check('16px Fixture') && [...document.fonts].some(font => font.status === 'loaded');
  results.stylesheet = getComputedStyle(document.body).backgroundColor === 'rgb(1, 2, 3)';
  results.inlineStyle = getComputedStyle(document.getElementById('react-style')).color === 'rgb(12, 34, 56)';
  try { new Function('return 1')(); results.evalBlocked = false; } catch { results.evalBlocked = true; }
  await script(null, 'window.inlineRan=true');
  results.inlineBlocked = window.inlineRan !== true;
  results.externalScriptBlocked = !(await script('https://unlisted.invalid/script.js'));
  results.mimeBlocked = !(await script('/wrong-type.js')) && window.badMimeRan !== true;
  const base = document.createElement('base'); base.href = 'https://unlisted.invalid/'; document.head.prepend(base);
  results.baseBlocked = new URL('relative', document.baseURI).origin === location.origin;
  results.api = await attempt(async () => (await (await fetch('https://api.rorasocial.com/fixture-api')).json()).ok);
  results.livekitHttps = await attempt(async () => (await (await fetch('https://fixture.livekit.cloud/fixture-api')).json()).ok);
  results.unlistedConnectBlocked = !(await attempt(() => fetch('https://unlisted.invalid/fixture-api')));
  results.livekitWss = await connection('wss://fixture.livekit.cloud/fixture');
  results.unlistedWssBlocked = !(await connection('wss://unlisted.invalid/fixture'));
  results.events = await new Promise(resolve => {
    const source = new EventSource('/fixture-events');
    source.onmessage = () => { source.close(); resolve(true); };
    source.onerror = () => { source.close(); resolve(false); };
  });
  results.worker = await new Promise(resolve => {
    const worker = new Worker('/worker.js');
    worker.onmessage = event => { worker.terminate(); resolve(event.data === 'worker-ok'); };
    worker.onerror = () => { worker.terminate(); resolve(false); };
  });
  results.dataImage = await attempt(() => image(`data:image/svg+xml,${encodeURIComponent(pixel)}`));
  const blob = URL.createObjectURL(new Blob([pixel], { type: 'image/svg+xml' }));
  results.blobImage = await attempt(() => image(blob)); URL.revokeObjectURL(blob);
  results.httpsImage = await attempt(() => image('https://preview.invalid/pixel.svg'));
  results.permissions = document.featurePolicy.allowsFeature('camera') && document.featurePolicy.allowsFeature('microphone') && !document.featurePolicy.allowsFeature('geolocation');
  state.done = true;
}
run().catch(() => { state.error = 'fixture did not complete'; });
