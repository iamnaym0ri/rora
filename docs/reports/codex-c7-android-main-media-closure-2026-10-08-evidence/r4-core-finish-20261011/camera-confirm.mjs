import { ui, topActivity, sleep, assert, safeWrite, PKG } from '../r4-pass1-20261010/common.mjs';
const out={atUtc:new Date().toISOString(),owner:'Taken',case:'CAMERA_CONFIRM_LOCAL_RETURN',before:topActivity()};
try{
 const nodes=ui.nodes();out.controls=nodes.filter(n=>/^(OK|Done|Retake|Use photo|Use picture|Retry|Cancel)$/i.test(n.text||n['content-desc']||'')).map(ui.brief);
 const ok=nodes.find(n=>/^(OK|Done|Use photo|Use picture)$/i.test(n.text||n['content-desc']||''));
 assert.ok(ok,'Native photo confirmation button required');ui.tap(ok);await sleep(1100);
 out.after=topActivity();assert.ok(out.after?.startsWith(PKG));out.result='PASS_RETURNED_TO_RORA';
}catch(e){out.error=String(e);process.exitCode=1;}
finally{ui.cleanup();safeWrite('../r4-core-finish-20261011/camera-confirm.json',out);}
process.stdout.write(JSON.stringify(out,null,2)+'\n');
