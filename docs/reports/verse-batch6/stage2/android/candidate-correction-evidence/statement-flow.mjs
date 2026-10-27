import {step,tap} from './flow.mjs';
tap("document.getElementById('sw-wall-statement')");step('key','123');step('text',' Canonical proof.');step('key','BACK');
step('aria','Save statement');step('shot','statement-confirmed');
step('aria','Open Verse menu');step('prefix','Edit wall statement');step('shot','statement-reopened');
process.stdout.write(JSON.stringify(step('read',`({value:document.getElementById('sw-wall-statement')?.value,disabled:[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')==='Save statement')?.disabled,writes:window.__CP09_FULL__.requests.filter(r=>r.method==='patch').length})`).value));
