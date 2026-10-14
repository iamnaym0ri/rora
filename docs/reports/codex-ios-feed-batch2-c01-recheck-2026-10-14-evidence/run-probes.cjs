const fs=require('fs');
const root='/Users/josh/Projects/rora-ios-feed2-cb0db';
const {webkit,chromium}=require(root+'/rora-frontend/node_modules/playwright');
const evidence=__dirname;
(async()=>{const engine=process.env.REVIEW_ENGINE||'webkit';const browser=await ({webkit,chromium}[engine]).launch({headless:true});
try {for(const name of process.argv.slice(2)) {const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});const page=await context.newPage();page.setDefaultTimeout(10000);page.setDefaultNavigationTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(String(e)));let result;
try {let bootSource=fs.readFileSync(root+'/rora-frontend/output/playwright/feed-batch2/boot.cjs','utf8');if(name==='s2-acknowledgments')bootSource=bootSource.replace('id: \"reader-1\"','id: \"100\"');const boot=eval('('+bootSource+')');await boot(page);const file=fs.existsSync(evidence+'/'+name+'.cjs')?evidence+'/'+name+'.cjs':root+'/docs/reports/feed-batch2/probes/'+name+'.cjs';const probe=eval('('+fs.readFileSync(file,'utf8')+')');result={engine,name,passed:true,evidence:await probe(page),pageErrors:errors};}
catch(e){result={engine,name,passed:false,error:String(e),stack:e.stack,pageErrors:errors};await page.screenshot({path:evidence+'/'+engine+'-'+name+'-failure.png'}).catch(()=>{});}
fs.writeFileSync(evidence+'/'+engine+'-'+name+'.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({engine,name,passed:result.passed,error:result.error,pageErrors:errors}));await context.close();}}
finally {await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
