import {step} from './flow.mjs';
const value=step('read',`({value:document.getElementById('sw-wall-statement')?.value,disabled:[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')==='Save statement')?.disabled,entryWithoutConfig:window.__CP09_FULL__.requests.filter(r=>r.path.includes('/enter/')).every(r=>r.response&&!Object.hasOwn(r.response.verse,'builder_config')),writes:window.__CP09_FULL__.requests.filter(r=>r.method==='patch').length})`).value;
process.stdout.write(JSON.stringify(value));
