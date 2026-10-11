import {ui,sleep,topActivity,assert,safeWrite} from '../r4-pass1-20261010/common.mjs';
const out={atUtc:new Date().toISOString(),case:'EXPORT323_CHOOSE_AUTHORIZED_PC'};
try{
 assert.match(topActivity()||'',/bluetooth.DevicePickerActivity/);
 let nodes=ui.nodes();const name=process.env.COMPUTERNAME;
 const matches=n=>(n.text||'').replace(/[\u200e\u200f\u202a-\u202e]/g,'').toLowerCase()===name.toLowerCase();
 let pc=nodes.find(matches);
 if(!pc){const scan=nodes.find(n=>n.text==='Scan');if(scan){ui.tap(scan);await sleep(3000);nodes=ui.nodes();pc=nodes.find(matches);}}
 assert.ok(pc,'Authorized PC must appear by exact local computer name');out.pcMatched=true;ui.tap(pc);await sleep(1400);
 out.activity=topActivity();out.controls=ui.nodes().filter(n=>/^(Pair|Cancel|Allow|OK|Bluetooth pairing request)$/i.test(n.text||n['content-desc']||'')).map(ui.brief);
 out.result='AUTHORIZED_PC_SELECTED';
}catch(e){out.error=String(e);process.exitCode=1;}
finally{ui.cleanup();safeWrite(`../r4-core-finish-20261011/${process.argv[2]||'export-pc'}.json`,out);}
process.stdout.write(JSON.stringify(out,null,2)+'\n');
