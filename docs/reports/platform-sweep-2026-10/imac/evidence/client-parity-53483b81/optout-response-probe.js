// Temporary phone setup only: changes one response field after the real member entry.
// No request/body/authority edits, imported modules, iframe, bridge, or storage access.
if (window.__parityOptout) throw new Error('probe already installed');
const proto = XMLHttpRequest.prototype;
const open = proto.open;
const desc = Object.getOwnPropertyDescriptor(proto, 'responseText');
const cache = new WeakMap();
const paths = new WeakMap();
const events = [];
proto.open = function(method, url, ...rest) { paths.set(this, {method, path: new URL(url, location.href).pathname}); return open.call(this, method, url, ...rest); };
Object.defineProperty(proto, 'responseText', {...desc, get() {
  const raw = desc.get.call(this);
  const info = paths.get(this);
  if (info?.path !== '/verses/enter/219' || this.readyState !== 4 || this.status !== 200) return raw;
  if (cache.get(this)?.original === raw) return cache.get(this).changed;
  const d = JSON.parse(raw);
  const m = d.manifest || d.verse?.manifest;
  if (!m || typeof m !== 'object') throw new Error('expected manifest missing');
  const original = m.runtime?.commandPanel?.enabled ?? null;
  m.runtime = {...m.runtime, commandPanel: {...m.runtime?.commandPanel, enabled: false}};
  const changed = JSON.stringify(d);
  cache.set(this,{original:raw,changed});
  events.push({at:new Date().toISOString(),path:info.path,status:this.status,originalEnabled:original,injectedEnabled:false,recipe:m.recipe?.key||null});
  return changed;
}});
window.__parityOptout = {events, restore(){proto.open=open;Object.defineProperty(proto,'responseText',desc);delete window.__parityOptout;}};
return {installed:true,target:'/verses/enter/219',field:'manifest.runtime.commandPanel.enabled',value:false,requestChanges:false,storageAccess:false};
