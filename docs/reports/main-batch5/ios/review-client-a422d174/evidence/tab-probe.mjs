import { webkit } from '../client-a422d174/rora-frontend/node_modules/playwright/index.mjs';
const b=await webkit.launch();const p=await b.newPage();await p.setContent('<button id="a">A</button><button id="b">B</button>');const out=[];
for(const key of ['Tab','Alt+Tab','Shift+Tab','Alt+Shift+Tab']) {await p.locator('#a').focus();await p.keyboard.press(key);out.push({key,active:await p.evaluate(()=>document.activeElement.id||document.activeElement.tagName)});}
await b.close();process.stdout.write(JSON.stringify({platform:process.platform,isolatedPlainHTML:true,results:out},null,2));
