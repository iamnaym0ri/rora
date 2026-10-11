import {ui,adb,sleep,topActivity,assert,safeWrite} from '../r4-pass1-20261010/common.mjs';
const out={atUtc:new Date().toISOString(),case:'EXPORT323_BLUETOOTH_TARGET'};
try{
 assert.match(topActivity()||'',/intentresolver/);
 let nodes=ui.nodes(),bt=nodes.find(n=>n.text==='Bluetooth'&&n.cx>0&&n.cx<1080);
 for(let i=0;i<3&&!bt;i++){
  const target=nodes.find(n=>n.package==='com.android.intentresolver'&&n['resource-id']?.endsWith('/text1')&&n.cy>1800);assert.ok(target);
  adb('shell','input','swipe','966',String(target.cy),'180',String(target.cy),'450');await sleep(400);
  nodes=ui.nodes();bt=nodes.find(n=>n.text==='Bluetooth'&&n.cx>0&&n.cx<1080);
 }
 assert.ok(bt,'Bluetooth target visible');out.target=ui.brief(bt);ui.tap(bt);await sleep(1200);
 out.activity=topActivity();
 const after=ui.nodes();const pc=process.env.COMPUTERNAME;
 out.pcFound=after.some(n=>(n.text||'').toLowerCase()===pc?.toLowerCase());
 out.controls=after.filter(n=>/^(Bluetooth|Cancel|Scan|Stop|Pair new device|Pair|Allow|Turn on|Available devices|Paired devices)$/i.test(n.text||n['content-desc']||'')).map(ui.brief);
 out.result='BLUETOOTH_DEVICE_CHOOSER';
}catch(e){out.error=String(e);process.exitCode=1;}
finally{ui.cleanup();safeWrite('../r4-core-finish-20261011/export-bluetooth.json',out);}
process.stdout.write(JSON.stringify(out,null,2)+'\n');
