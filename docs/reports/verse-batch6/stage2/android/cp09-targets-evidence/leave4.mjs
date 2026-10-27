import {step,button,cap} from './flow.mjs';
import {writeFileSync} from 'node:fs';
step('goto','Showcase member');step('aria','Open Verse menu');button('Overview');
writeFileSync(new URL('leave4-persona-before.json',import.meta.url),JSON.stringify(step('read',"window.__CP09_FULL__.data.variants.find(v=>v.id===9700).responses['/verses/enter/gallery-homerail-whitecube-owner-v2'].data.subAcc"),null,2));
button('Leave this Verse');cap('leave4-confirm');button('Yes, do it');cap('leave4-receipt');button('Return to your Verses');cap('leave4-main');
process.stdout.write(JSON.stringify(step('state')));
