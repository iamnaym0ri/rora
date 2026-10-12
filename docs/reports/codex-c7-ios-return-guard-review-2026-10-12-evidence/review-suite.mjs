import {webkit} from '@playwright/test';
import {readFileSync,writeFileSync} from 'node:fs';
const out=[],browser=await webkit.launch({headless:true});
const dir='output/playwright/return-guard/';
try {
 for(const [label,status,port] of [['old-negative',403,47852],['new-denial',403,47851],['new-success',200,47851],['new-not-found',404,47851],['new-transient',500,47851]]){
 const context=await browser.newContext();const page=await context.newPage();page.setDefaultTimeout(20000);
 try{let source=readFileSync(dir+'refresh-'+status+'.cli.js','utf8').replaceAll('47851',String(port));
 // Independently require two real restore requests, exact anchor tolerance and retained rows/feedback later.
 source=source.replace("if(!heldCount)throw Error('No held restore request');","if(heldCount<2)throw Error('Race requires two real held restore requests');");
 source=source.replace("const settled=await capture(),after=await composer();","await page.waitForTimeout(800); const settled=await capture(),after=await composer();");
 source=source.replace("const errors=[];","const errors=[];if(Math.abs(initial.anchor?.offset-before.anchor?.offset)>2)errors.push('cached anchor exceeds2px');");
 const result=await eval('('+source+')')(page);out.push({label,source:port===47852?'15059d79':'b4ebb0e4',...result});console.log(label,JSON.stringify({pass:result.pass,held:result.heldCount,after:result.after,errors:result.errors}));
 }catch(e){out.push({label,harnessError:String(e.stack)});console.log(label,String(e));}finally{await context.close();}
 }
}finally{await browser.close();writeFileSync('/Users/josh/Downloads/roraDev/2026-10-08-codex-c7-ios/041-return-guard-review-evidence/webkit-race.json',JSON.stringify(out,null,2));}
if(out.some(r=>r.harnessError||r.label==='old-negative'?(r.harnessError||r.pass||!r.after?.canReply):!r.pass))process.exitCode=1;
