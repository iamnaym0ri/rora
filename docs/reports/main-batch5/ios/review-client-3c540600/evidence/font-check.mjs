import { chromium } from '../client-3c540600/rora-frontend/node_modules/@playwright/test/index.mjs';
import {writeFileSync} from 'node:fs';
const b=await chromium.launch();const p=await b.newPage({viewport:{width:414,height:896}});
await p.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
await p.goto('http://127.0.0.1:5198/tests/fixtures/batch5-round3-cards.html');await p.locator('.main-verses-mobile-card').first().waitFor();
await p.addStyleTag({url:'http://127.0.0.1:5198/src/verses/identityFonts.css'});
const result=await p.evaluate(()=>{const e=[...document.querySelectorAll('.main-verses-mobile-card-copy strong')].find(e=>e.textContent==='Aesthetic');return {mainName:e?.textContent,mainFont:e?getComputedStyle(e).fontFamily:null,mainToken:getComputedStyle(document.documentElement).getPropertyValue('--verse-font-aesthetics'),nativeIdentityToken:getComputedStyle(document.documentElement).getPropertyValue('--rora-aesthetic-identity-font')};});
writeFileSync(new URL('font-check.json',import.meta.url),JSON.stringify(result,null,2));console.log(result);await b.close();
