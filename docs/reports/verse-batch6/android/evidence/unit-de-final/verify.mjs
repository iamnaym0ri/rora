import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const dir=new URL('.',import.meta.url),files=readdirSync(dir),checks=[],coverage={};
const historicalHarnessFailures=['E-homeRail-whiteCube-V2-statement-200','E-nr1-reproduce-0'];
for(const name of files.filter(n=>n.endsWith('-keyboard.json'))){
 const v=JSON.parse(readFileSync(new URL(name,dir)));
 const valid=v.cover>100&&v.outer===0&&v.scale===1&&v.field.rect.top>=0&&v.field.rect.bottom<=v.visible+2;
 checks.push({name,kind:'native keyboard geometry',pass:valid});
 coverage[name.split('-')[0]]=(coverage[name.split('-')[0]]||0)+1;
}
for(const name of files.filter(n=>n.endsWith('-status.json')&&!n.startsWith('preinstall'))){
 const v=JSON.parse(readFileSync(new URL(name,dir)));
 if(v.screen)checks.push({name,kind:'native Back dismisses IME',pass:v.screen.keyboardShown===false});
}
for(const name of files.filter(n=>n.endsWith('-return.json'))){
 const v=JSON.parse(readFileSync(new URL(name,dir)));
 if(v.origin)checks.push({name,kind:'exact Main return',pass:v.origin.route===v.finish.route&&Math.abs(v.origin.scroll-v.finish.scroll)<=1&&v.finish.outer===0});
 else checks.push({name,kind:'gallery return',pass:Math.abs(v.listTop-v.restored)<=1});
}
for(const name of files.filter(n=>n.endsWith('-retained.json'))){const v=JSON.parse(readFileSync(new URL(name,dir)));if(!historicalHarnessFailures.some(p=>name.startsWith(p)))checks.push({name,kind:'input destination retained after immediate Back',pass:v.retained===true||v.present===true});}
for(const name of files.filter(n=>n.startsWith('E-media-')&&n.endsWith('-loaded.json'))){const v=JSON.parse(readFileSync(new URL(name,dir)));checks.push({name,kind:'synthetic authorized bytes through native blob loader',pass:v.some(i=>i.state==='ready'&&i.src.startsWith('blob:')&&i.w>0&&i.h>0)&&v.every(i=>i.state==='ready')});}
for(const name of files.filter(n=>n.startsWith('E-chooser-final-')&&n.endsWith('-appearance.json'))){const v=JSON.parse(readFileSync(new URL(name,dir)));checks.push({name,kind:'native chooser uses Verse palette and icon Cancel',pass:v.expected.background===v.appearance.background&&v.expected.color===v.appearance.color&&v.appearance.marked&&!v.appearance.cancel});}
const preservation=JSON.parse(readFileSync(new URL('preservation.json',dir))),cleanup=JSON.parse(readFileSync(new URL('cleanup-status.json',dir))),artifact=JSON.parse(readFileSync(new URL('final-artifact.json',dir)));
checks.push({name:'preservation.json',kind:'exact ordinary installed bytes and owner data retained',pass:preservation.ordinarySha256===preservation.installedSha256&&preservation.journalEqual&&preservation.rowsEqual&&preservation.accountAfter[0]==='30'&&preservation.retainedCookiesEqual&&!preservation.localStorageChanged.length});
checks.push({name:'cleanup-status.json',kind:'launcher and no keyboard lock or forward',pass:cleanup.topActivity.startsWith('com.sec.android.app.launcher/')&&!cleanup.screen.keyboardShown&&!cleanup.lock&&!cleanup.forwards});
checks.push({name:'final-artifact.json',kind:'ordinary artifact has no fixture hooks',pass:artifact.forbiddenFixtureMarkers.length===0&&artifact.config.server.hostname==='localhost'});
const manifest=Object.fromEntries(files.filter(n=>!['evidence-manifest.json','verification.json'].includes(n)).map(n=>[n,createHash('sha256').update(readFileSync(new URL(n,dir))).digest('hex')]));
const result={evidence:'Android component only; independent iPhone review pending',coverage,historicalHarnessFailures,checks,failed:checks.filter(x=>!x.pass)};
writeFileSync(new URL('verification.json',dir),JSON.stringify(result,null,2)+'\n');
writeFileSync(new URL('evidence-manifest.json',dir),JSON.stringify(manifest,null,2)+'\n');
process.stdout.write(JSON.stringify({checks:checks.length,failed:result.failed,coverage}));
if(result.failed.length)process.exitCode=1;
