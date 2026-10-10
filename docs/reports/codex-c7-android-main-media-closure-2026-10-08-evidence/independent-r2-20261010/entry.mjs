import { connect,snapshot,settings,finish,R,C,frontendTree,adb,PKG,assert } from './common.mjs';
const out={startedAtUtc:new Date().toISOString(),scope:'C7-A-INDEPENDENT-R2',build:'pr-12',R,C,frontendTree,revision:2};let d;
try {
  out.settingsBefore=settings();
  out.deviceDensity=adb('shell','wm','density').trim();
  const dump=adb('shell','dumpsys','package',PKG);
  out.package=Object.fromEntries(['versionCode','versionName','firstInstallTime','lastUpdateTime'].map(k=>[k,dump.match(new RegExp('\\b'+k+'=([^\\r\\n]+)'))?.[1]?.trim()||null]));
  out.cameraPermission=dump.match(/android.permission.CAMERA: granted=(true|false)/)?.[1]||'unknown';
  d=await connect(out,{foreground:true});
  out.identity=await d.ev(`(async()=>{const r=await fetch('https://api.rorasocial.com/rora/main/me',{credentials:'include',signal:AbortSignal.timeout(8000)});const j=await r.json();return{status:r.status,accountId:j?.user?.id??null}})()`);
  assert.equal(out.identity.status,200);assert.equal(out.identity.accountId,30);
  out.state=await snapshot(d);
  assert.equal(out.state.actions,0);assert.equal(out.state.instrumentation.length,0);assert.equal(out.state.editorOpen,false);
  out.result='ENTRY_PASS';
}catch(error){out.result='ENTRY_BLOCKED';out.error=String(error.message).slice(0,250);process.exitCode=1;}
finally{finish(d,out,'entry.json');}
process.stdout.write(JSON.stringify(out)+'\n');
