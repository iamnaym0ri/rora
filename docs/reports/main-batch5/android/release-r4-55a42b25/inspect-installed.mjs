// Read-only WebView/asset inspection. No store injection or outage simulation.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const manifest = JSON.parse(readFileSync(new URL('build-verify.json', import.meta.url)));
const targets = manifest.assets.filter(asset => /\.(js|css|html)$/.test(asset.path));
const expression = `(async()=>{
 const hash=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');
 const assets=[];
 for(const target of ${JSON.stringify(targets)}) {
   const response=await fetch(new URL('/'+target.path,location.origin));
   const bytes=await response.arrayBuffer();
   assets.push({path:target.path,status:response.status,sha256:await hash(bytes),expected:target.sha256});
 }
 const rules=[];
 const visit=list=>{for(const rule of list){if(rule.selectorText?.includes('.rora-service-')&&!rule.selectorText.includes('rora-service-access'))rules.push(rule.cssText);if(rule.cssRules)visit(rule.cssRules)}};
 for(const sheet of document.styleSheets){try{visit(sheet.cssRules)}catch{}}
 return {route:location.pathname,entry:[...document.scripts].map(s=>s.src).filter(Boolean),assets,rules,
   fixtures:document.querySelectorAll('[data-service-notice-fixture]').length,
   fixtureControls:[...document.querySelectorAll('button')].filter(e=>/^Fixture (uncertain|offline|service)$|^Hide fixtures$/.test(e.textContent)).length,
   layers:document.querySelectorAll('.rora-service-layer').length,resume:document.querySelectorAll('.rora-service-resume').length,
   inert:document.querySelectorAll('[inert]').length,
   locks:{html:document.documentElement.style.overflow,body:document.body.style.overflow,touch:document.body.style.touchAction},
   viewport:{width:innerWidth,height:innerHeight,scale:visualViewport?.scale},
   modal:document.querySelector('.rora-service-dialog')?.dataset?.serviceKind||null};
})()`;
const raw = execFileSync(process.execPath, ['C:/Users/Joshua/rora-device-tools/android/phone.mjs', 'web', 'eval', expression],
  { encoding: 'utf8', cwd: root, maxBuffer: 8 * 1024 * 1024 });
const result = JSON.parse(raw);
if (!result.ok) throw new Error('Read-only installed-bundle inspection failed');
writeFileSync(new URL(`${process.argv[2] || 'installed-inspection'}.json`, import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ at: result.at, route: result.value.route, assets: result.value.assets.length,
  allAssetsMatch: result.value.assets.every(asset => asset.status === 200 && asset.sha256 === asset.expected),
  fixtures: result.value.fixtures, fixtureControls: result.value.fixtureControls, layers: result.value.layers,
  resume: result.value.resume, inert: result.value.inert, locks: result.value.locks, rules: result.value.rules.length }) + '\n');
